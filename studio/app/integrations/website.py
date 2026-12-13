"""Public website analysis for lead intelligence.

Reads only publicly served pages, honours robots.txt, refuses private/internal
addresses (SSRF guard), and returns *evidence*: every signal carries the URL it was
found on. Nothing is inferred when a page can't be read.
"""
from __future__ import annotations

import ipaddress
import re
import socket
from datetime import datetime, timezone
from html import unescape
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx

from ..config import get_settings

USER_AGENT = "Mozilla/5.0 (compatible; StudioResearchBot/1.0; public business research)"
MAX_BYTES = 1_500_000

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+?1[\s.-]?)?\(?\b[2-9]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b")
SOCIAL = {
    "facebook": r"facebook\.com/(?!sharer|share|plugins|tr\b|dialog)[A-Za-z0-9_.-]+",
    "instagram": r"instagram\.com/[A-Za-z0-9_.]+",
    "tiktok": r"tiktok\.com/@[A-Za-z0-9_.]+",
    "youtube": r"youtube\.com/(?:@|c/|channel/|user/)[A-Za-z0-9_.-]+",
    "linkedin": r"linkedin\.com/(?:company|in)/[A-Za-z0-9_.-]+",
    "x": r"(?:twitter|x)\.com/(?!intent|share)[A-Za-z0-9_]+",
}
VIDEO_PATTERNS = [r"<video\b", r"youtube\.com/embed/", r"youtube-nocookie\.com/embed/", r"player\.vimeo\.com",
                  r"fast\.wistia\.", r"tiktok\.com/embed", r"\.mp4[\"'?]"]
PIXELS = {
    "meta_pixel": r"connect\.facebook\.net/[^\"']*/fbevents\.js|fbq\(['\"]init",
    "google_ads": r"gtag\(['\"]config['\"],\s*['\"]AW-|googleadservices\.com",
    "google_tag_manager": r"googletagmanager\.com/gtm\.js",
    "tiktok_pixel": r"analytics\.tiktok\.com",
}
PROMO_RE = re.compile(
    r"([^.<>\n]{0,80}\b(?:\d{1,2}% off|special offer|limited time|grand opening|now open|new menu|"
    r"coupon|promo code|financing available|free (?:estimate|inspection|consultation|quote)|"
    r"this (?:week|month)'s special|holiday special|sale ends)\b[^.<>\n]{0,80})", re.I)
SKIP_EMAIL_DOMAINS = ("example.com", "sentry.io", "wixpress.com", "domain.com", "email.com", "godaddy.com")


class UnsafeUrl(ValueError):
    pass


def normalize_url(url: str) -> str:
    url = (url or "").strip()
    if not url:
        raise UnsafeUrl("empty url")
    if "://" in url and not re.match(r"^https?://", url, re.I):
        raise UnsafeUrl("only public http(s) URLs are allowed")
    if not re.match(r"^https?://", url, re.I):
        url = "https://" + url
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise UnsafeUrl("only public http(s) URLs are allowed")
    return url


def domain_of(url: str) -> str:
    host = urlparse(normalize_url(url)).hostname or ""
    return host.lower().removeprefix("www.")


def assert_public(url: str) -> None:
    host = urlparse(url).hostname
    if not host or host == "localhost" or host.endswith(".local") or host.endswith(".internal"):
        raise UnsafeUrl("internal hosts are not allowed")
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror as e:
        raise UnsafeUrl(f"cannot resolve {host}") from e
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise UnsafeUrl("private network addresses are not allowed")


def _robots_allows(client: httpx.Client, url: str) -> bool:
    p = urlparse(url)
    rp = RobotFileParser()
    try:
        r = client.get(f"{p.scheme}://{p.netloc}/robots.txt")
        if r.status_code >= 400:
            return True
        rp.parse(r.text.splitlines())
        return rp.can_fetch(USER_AGENT, url)
    except httpx.HTTPError:
        return True


def _fetch(client: httpx.Client, url: str) -> tuple[str, str, int]:
    assert_public(url)
    with client.stream("GET", url) as r:
        final = str(r.url)
        assert_public(final)  # redirects must stay public too
        buf = b""
        for chunk in r.iter_bytes():
            buf += chunk
            if len(buf) > MAX_BYTES:
                break
        ctype = r.headers.get("content-type", "")
        if "html" not in ctype and "text" not in ctype:
            return final, "", r.status_code
        return final, buf.decode(r.encoding or "utf-8", errors="replace"), r.status_code


def _text(html: str) -> str:
    html = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
    return unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)))


def _contact_pages(base: str, html: str) -> list[str]:
    links = re.findall(r"href=[\"']([^\"'#]+)[\"']", html, re.I)
    out = []
    for href in links:
        if re.search(r"contact|about|location|specials|promotions|offers", href, re.I):
            u = urljoin(base, href)
            if urlparse(u).netloc == urlparse(base).netloc and u not in out:
                out.append(u)
    return out[:2]


def analyze(url: str) -> dict:
    """Return a structured evidence report for a business website."""
    url = normalize_url(url)
    s = get_settings()
    report: dict = {
        "url": url, "reachable": False, "checked_at": datetime.now(timezone.utc).isoformat(),
        "pages": [], "emails": [], "phones": [], "has_contact_form": False, "video": [],
        "social": {}, "pixels": [], "promotions": [], "copyright_year": None,
        "title": None, "description": None, "error": None,
    }
    try:
        with httpx.Client(timeout=s.outbound_http_timeout, follow_redirects=True, max_redirects=5,
                          headers={"User-Agent": USER_AGENT}) as client:
            if not _robots_allows(client, url):
                report["error"] = "robots.txt disallows automated reading of this site"
                return report
            final, html, status = _fetch(client, url)
            report["final_url"] = final
            report["status"] = status
            if status >= 400 or not html:
                report["error"] = f"homepage returned HTTP {status}"
                return report
            report["reachable"] = True
            pages = [(final, html)]
            for extra in _contact_pages(final, html):
                try:
                    if _robots_allows(client, extra):
                        f2, h2, st2 = _fetch(client, extra)
                        if st2 < 400 and h2:
                            pages.append((f2, h2))
                except (httpx.HTTPError, UnsafeUrl):
                    continue
    except UnsafeUrl as e:
        report["error"] = str(e)
        return report
    except httpx.HTTPError as e:
        report["error"] = f"could not load site: {type(e).__name__}"
        return report

    home = pages[0][1]
    m = re.search(r"<title[^>]*>(.*?)</title>", home, re.I | re.S)
    report["title"] = unescape(m.group(1).strip())[:200] if m else None
    m = re.search(r"<meta[^>]+name=[\"']description[\"'][^>]+content=[\"']([^\"']*)", home, re.I)
    report["description"] = unescape(m.group(1).strip())[:300] if m else None
    site_domain = domain_of(url)

    for page_url, html in pages:
        report["pages"].append(page_url)
        text = _text(html)
        mailtos = re.findall(r"mailto:([^\"'?]+)", html, re.I)
        for e in mailtos + EMAIL_RE.findall(text):
            e = unescape(e).strip().lower()
            if EMAIL_RE.fullmatch(e) and not e.endswith(SKIP_EMAIL_DOMAINS) and not re.search(r"\.(png|jpg|gif|webp)$", e):
                if e not in [x["value"] for x in report["emails"]]:
                    report["emails"].append({"value": e, "source": page_url,
                                             "same_domain": e.split("@")[1].removeprefix("www.") == site_domain})
        tels = re.findall(r"tel:([+\d().\s-]{7,})", html, re.I)
        for p in tels + PHONE_RE.findall(text):
            digits = re.sub(r"\D", "", p)[-10:]
            if len(digits) == 10 and digits not in [x["digits"] for x in report["phones"]]:
                report["phones"].append({"value": p.strip(), "digits": digits, "source": page_url})
        if re.search(r"<form\b", html, re.I) and re.search(r"(email|message|phone)", html, re.I):
            report["has_contact_form"] = True
        for pat in VIDEO_PATTERNS:
            if re.search(pat, html, re.I):
                report["video"].append({"signal": pat, "source": page_url})
        for net, pat in SOCIAL.items():
            if net not in report["social"]:
                m = re.search(pat, html, re.I)
                if m:
                    report["social"][net] = {"url": "https://" + m.group(0), "source": page_url}
        for name, pat in PIXELS.items():
            if re.search(pat, html, re.I) and name not in [x["name"] for x in report["pixels"]]:
                report["pixels"].append({"name": name, "source": page_url})
        for snip in PROMO_RE.findall(text)[:3]:
            snip = snip.strip()
            if snip and len(report["promotions"]) < 5:
                report["promotions"].append({"text": snip[:200], "source": page_url})
        years = [int(y) for y in re.findall(r"(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(20\d{2})", html, re.I)]
        if years:
            report["copyright_year"] = max(years + [report["copyright_year"] or 0])
    return report
