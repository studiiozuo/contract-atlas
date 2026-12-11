"""ASS subtitle generation for burned-in captions.

All caption times passed in are absolute source-timeline seconds; they are rebased to
clip time (``t - start``) and clipped to ``[start, end]``.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Iterable, Optional, Sequence

PRESETS = ("bold", "karaoke", "minimal", "podcast", "gaming")

DEFAULT_PRIMARY = "#F4F7FA"
DEFAULT_HIGHLIGHT = "#39F5AC"
_HEX_RE = re.compile(r"^#?([0-9a-fA-F]{6})$")
_ZWSP = "​"


@dataclass
class Cue:
    start: float
    end: float
    text: str
    emphasis: list[str] = field(default_factory=list)


@dataclass
class CaptionStyle:
    preset: str = "bold"
    font: str = "Inter"
    primary_color: str = DEFAULT_PRIMARY
    highlight_color: str = DEFAULT_HIGHLIGHT
    font_size: int = 64
    position: str = "lower"


def ass_color(hex_color: Optional[str], default: str, alpha: int = 0) -> str:
    """'#RRGGBB' -> '&HAABBGGRR' (ASS colour, alpha 00 = opaque)."""
    m = _HEX_RE.match((hex_color or "").strip())
    if not m:
        m = _HEX_RE.match(default)
    assert m
    rgb = m.group(1).upper()
    rr, gg, bb = rgb[0:2], rgb[2:4], rgb[4:6]
    return f"&H{alpha:02X}{bb}{gg}{rr}"


def _inline_color(ass_col: str) -> str:
    # override tag \c wants &HBBGGRR& (no alpha)
    return f"&H{ass_col[4:]}&"


def escape_ass_text(text: str) -> str:
    """Escape caption text so it renders literally in libass.

    - backslash: followed by a zero-width space so sequences like ``\\N``/``\\h`` are not
      interpreted as ASS escapes;
    - ``{`` / ``}``: escaped as ``\\{`` / ``\\}`` so they never open override blocks;
    - newlines become ``\\N`` hard line breaks.
    """
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\\", "\\" + _ZWSP)
    text = text.replace("{", "\\{").replace("}", "\\}")
    text = text.replace("\n", "\\N")
    return text


def format_time(t: float) -> str:
    if t < 0:
        t = 0.0
    cs = int(round(t * 100))
    h, rem = divmod(cs, 360000)
    m, rem = divmod(rem, 6000)
    s, c = divmod(rem, 100)
    return f"{h}:{m:02d}:{s:02d}.{c:02d}"


def rebase_cues(cues: Iterable[Cue], start: float, end: float) -> list[Cue]:
    """Clip cues to [start, end] and shift to clip time; drop cues outside the window."""
    out: list[Cue] = []
    for c in cues:
        s = max(float(c.start), start)
        e = min(float(c.end), end)
        if e - s < 0.01 or not (c.text or "").strip():
            continue
        out.append(Cue(start=s - start, end=e - start, text=c.text, emphasis=list(c.emphasis or [])))
    out.sort(key=lambda c: (c.start, c.end))
    return out


def _norm_word(w: str) -> str:
    return re.sub(r"[^\w']+", "", w.lower())


def _emphasis_set(emphasis: Sequence[str]) -> set[str]:
    words: set[str] = set()
    for phrase in emphasis or []:
        for w in str(phrase).split():
            n = _norm_word(w)
            if n:
                words.add(n)
    return words


def _sanitize_font(font: Optional[str]) -> str:
    f = re.sub(r"[,\r\n{}\\]", "", font or "").strip()
    return f or "Inter"


def _render_text(cue: Cue, preset: str, primary: str, highlight: str) -> str:
    """Build the ASS event text: escaped words, emphasis coloured, karaoke timing."""
    emph = _emphasis_set(cue.emphasis)
    lines = cue.text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    hi = _inline_color(highlight)
    pr = _inline_color(primary)
    all_words = [w for line in lines for w in line.split()]
    n_words = max(1, len(all_words))
    dur_cs = max(1, int(round((cue.end - cue.start) * 100)))
    base_k, extra = divmod(dur_cs, n_words)
    idx = 0
    out_lines: list[str] = []
    for line in lines:
        parts: list[str] = []
        for w in line.split():
            esc = escape_ass_text(w)
            if preset == "gaming" or preset == "bold":
                esc = esc.upper()
                # upper() must not alter escape sequences; \N etc. never occur in a word
            if _norm_word(w) in emph:
                esc = f"{{\\c{hi}}}{esc}{{\\c{pr}}}"
            if preset == "karaoke":
                k = base_k + (1 if idx < extra else 0)
                esc = f"{{\\kf{k}}}{esc}"
            parts.append(esc)
            idx += 1
        out_lines.append(" ".join(parts))
    return "\\N".join(out_lines)


def build_ass(
    cues: Sequence[Cue],
    style: CaptionStyle,
    width: int,
    height: int,
    duration: float,
    safe_top: float = 0.10,
    safe_bottom: float = 0.20,
    hook_text: Optional[str] = None,
    cta_text: Optional[str] = None,
) -> str:
    """Return a complete ASS document. ``cues`` must already be clip-relative."""
    preset = style.preset if style.preset in PRESETS else "bold"
    primary = ass_color(style.primary_color, DEFAULT_PRIMARY)
    highlight = ass_color(style.highlight_color, DEFAULT_HIGHLIGHT)
    black = "&H00000000"
    font = _sanitize_font(style.font)
    size = int(max(12, min(int(style.font_size or 64), height // 6)))
    safe_top = min(max(safe_top or 0.0, 0.0), 0.45)
    safe_bottom = min(max(safe_bottom or 0.0, 0.0), 0.45)

    margin_lr = int(round(width * 0.07))
    bottom_margin = int(round(safe_bottom * height)) + int(round(height * 0.02))
    top_margin = int(round(safe_top * height)) + int(round(height * 0.02))
    if style.position == "middle":
        alignment, margin_v = 5, 0
    else:
        alignment, margin_v = 2, bottom_margin

    # name: (font, size, primary, secondary, outline, back, bold, italic, border_style, outline_w, shadow)
    if preset == "bold":
        cap = (size, primary, primary, black, "&H80000000", -1, 0, 1, max(3, size // 12), 0)
    elif preset == "karaoke":
        # \kf sweeps from SecondaryColour to PrimaryColour: spoken words turn highlight colour
        cap = (size, highlight, primary, black, "&H80000000", -1, 0, 1, max(3, size // 14), 0)
    elif preset == "minimal":
        cap = (int(size * 0.8), primary, primary, "&H60000000", "&H80000000", 0, 0, 1, 2, 1)
    elif preset == "podcast":
        cap = (int(size * 0.85), primary, primary, "&H50000000", "&H50000000", -1, 0, 3, max(8, size // 6), 0)
    else:  # gaming: big italic caps, heavy outline + drop shadow
        cap = (int(size * 1.05), primary, primary, black, "&H80000000", -1, -1, 1, max(4, size // 10), 3)

    def style_line(name, fsize, prim, sec, outl, back, bold, italic, bstyle, ow, shadow, align, mv):
        return (
            f"Style: {name},{font},{fsize},{prim},{sec},{outl},{back},{bold},{italic},0,0,"
            f"100,100,0,0,{bstyle},{ow},{shadow},{align},{margin_lr},{margin_lr},{mv},1"
        )

    hook_size = int(size * 1.0)
    lines = [
        "[Script Info]",
        "; generated by pixelspun video-service",
        "ScriptType: v4.00+",
        f"PlayResX: {width}",
        f"PlayResY: {height}",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "YCbCr Matrix: TV.709",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, "
        "Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        style_line("Caption", *cap, alignment, margin_v),
        style_line("Hook", hook_size, primary, primary, black, "&H80000000", -1, 0, 3, max(10, hook_size // 5), 0, 8, top_margin),
        style_line("CTA", hook_size, black, black, highlight, highlight, -1, 0, 3, max(10, hook_size // 5), 0, 8, top_margin),
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]

    for c in cues:
        s, e = max(0.0, c.start), min(duration, c.end)
        if e - s < 0.01:
            continue
        text = _render_text(Cue(s, e, c.text, c.emphasis), preset, primary, highlight)
        lines.append(f"Dialogue: 0,{format_time(s)},{format_time(e)},Caption,,0,0,0,,{text}")

    if hook_text and hook_text.strip():
        e = min(3.0, duration)
        lines.append(f"Dialogue: 1,{format_time(0)},{format_time(e)},Hook,,0,0,0,,{escape_ass_text(hook_text.strip())}")
    if cta_text and cta_text.strip():
        s = max(0.0, duration - 3.0)
        lines.append(f"Dialogue: 1,{format_time(s)},{format_time(duration)},CTA,,0,0,0,,{escape_ass_text(cta_text.strip())}")

    return "\n".join(lines) + "\n"
