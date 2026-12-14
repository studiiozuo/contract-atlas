"""Polite HTTP for the radar: declared User-Agent, robots.txt, rate limit, honest errors.

Every fetch either returns bytes or raises SourceError with a status the dashboard
shows verbatim: "blocked" (the network refused the host), "needs_config",
"robots" (the site asked crawlers not to fetch that path) or "error".
"""
from __future__ import annotations

import time
import urllib.error
import urllib.request
import urllib.robotparser
from urllib.parse import urlsplit

AGENT = "BathtubRadar/0.1 (+founder research tool; low volume)"


class SourceError(Exception):
    def __init__(self, status: str, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class Fetcher:
    def __init__(self, agent: str = AGENT, delay_s: float = 1.0, timeout: float = 25.0):
        self.agent = agent
        self.delay_s = delay_s
        self.timeout = timeout
        self._last: dict[str, float] = {}
        self._robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}
        self.requests = 0

    def _wait(self, host: str) -> None:
        gap = time.monotonic() - self._last.get(host, 0.0)
        if gap < self.delay_s:
            time.sleep(self.delay_s - gap)
        self._last[host] = time.monotonic()

    def _raw(self, url: str, accept: str) -> bytes:
        host = urlsplit(url).netloc
        self._wait(host)
        req = urllib.request.Request(url, headers={"User-Agent": self.agent, "Accept": accept, "Accept-Encoding": "identity"})
        self.requests += 1
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403) and "agent proxy" in (e.read() or b"").decode("utf-8", "ignore").lower():
                raise SourceError("blocked", f"{host}: this environment's network does not allow the host") from e
            raise SourceError("error", f"{host}: HTTP {e.code}") from e
        except urllib.error.URLError as e:
            reason = str(e.reason)
            if "403" in reason or "Tunnel" in reason or "tunnel" in reason:
                raise SourceError("blocked", f"{host}: this environment's network does not allow the host") from e
            raise SourceError("error", f"{host}: {reason}") from e
        except TimeoutError as e:
            raise SourceError("error", f"{host}: timed out") from e

    def allowed(self, url: str) -> bool:
        """robots.txt check; a missing robots.txt means allowed, a blocked host raises."""
        parts = urlsplit(url)
        base = f"{parts.scheme}://{parts.netloc}"
        if base not in self._robots:
            rp = urllib.robotparser.RobotFileParser()
            try:
                rp.parse(self._raw(base + "/robots.txt", "text/plain").decode("utf-8", "ignore").splitlines())
                self._robots[base] = rp
            except SourceError as e:
                if e.status == "blocked":
                    raise
                self._robots[base] = None
        rp = self._robots[base]
        return True if rp is None else rp.can_fetch(self.agent, url)

    def get(self, url: str, accept: str = "*/*", robots: bool = True) -> bytes:
        if robots and not self.allowed(url):
            raise SourceError("robots", f"{urlsplit(url).netloc} asks crawlers not to fetch {urlsplit(url).path}")
        return self._raw(url, accept)
