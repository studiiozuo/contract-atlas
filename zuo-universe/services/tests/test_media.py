import shutil
import subprocess

import pytest
from PIL import Image

from zuo_services.images import derive, formats, srcset
from zuo_services.manifest import build
from zuo_services.reports import render
from zuo_services.video import probe, thumbnails
from conftest import THEME


def test_image_derivatives_strip_metadata(tmp_path):
    src = tmp_path / "poster.jpg"
    im = Image.new("RGB", (2000, 1000), (20, 40, 90))
    exif = Image.Exif()
    exif[0x8825] = {1: "N"}  # GPS IFD
    im.save(src, exif=exif)
    res = derive(src, tmp_path / "out", (480, 960, 4000))
    assert {r["width"] for r in res} == {480, 960, 2000}  # never upscales
    assert {r["format"] for r in res} == set(formats())
    for r in res:
        with Image.open(tmp_path / "out" / r["file"]) as o:
            assert not o.getexif()
    assert "480w" in srcset(res, "webp", "/img")


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")
def test_video_probe_and_thumbnails(tmp_path):
    clip = tmp_path / "clip.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=24:duration=2",
                    "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-shortest",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(clip)], check=True)
    meta = probe(clip)
    assert meta["width"] == 320 and meta["has_audio"] and 1.5 < meta["duration"] < 2.5
    thumbs = thumbnails(clip, tmp_path / "t", 3)
    assert len(thumbs) == 3 and all(p.stat().st_size > 0 for p in thumbs)


def test_manifest_covers_every_asset():
    m = build(THEME / "assets")
    assert m["unlicensed"] == []
    assert any(f["path"].startswith("models/") for f in m["files"])


def test_report_renders():
    md = render([{"page": "/", "device": "desktop", "renderer": "swiftshader", "lcp": 900, "fcp": 400, "cls": 0.01,
                  "fps": 58, "longTasks": 2, "jsBytes": 400000, "transferBytes": 900000}])
    assert "| / | desktop |" in md and "0 of 1" in md
