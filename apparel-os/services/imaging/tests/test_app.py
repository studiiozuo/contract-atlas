import io
import json

from fastapi.testclient import TestClient
from PIL import Image

from app import app, normalize_image

client = TestClient(app)


def png_bytes(img: Image.Image, **kw) -> bytes:
    b = io.BytesIO()
    img.save(b, format="PNG", **kw)
    return b.getvalue()


def art(w=600, h=400, bg=(0, 0, 0, 0)):
    img = Image.new("RGBA", (w, h), bg)
    for x in range(100, 500):
        for y in range(100, 300):
            img.putpixel((x, y), (220, 40, 40, 255))
    return img


def test_health():
    assert client.get("/health").json()["ok"] is True


def test_inspect_reports_transparency_and_dpi():
    r = client.post("/inspect", files={"file": ("a.png", png_bytes(art(), dpi=(72, 72)), "image/png")})
    j = r.json()
    assert r.status_code == 200
    assert j["width"] == 600 and j["mode"] == "RGBA"
    assert j["dpi"] == [72.0, 72.0]
    assert j["alpha"]["cornersOpaque"] == 0
    assert j["alpha"]["transparentPct"] > 50


def test_normalize_downscales_to_exact_canvas_with_300_dpi():
    big = art().resize((6000, 4000))  # art block becomes 4000x2000
    r = client.post("/normalize", files={"file": ("a.png", png_bytes(big), "image/png")}, data={"width": "450", "height": "540"})
    assert r.status_code == 200
    out = Image.open(io.BytesIO(r.content))
    assert out.size == (450, 540)
    assert out.mode == "RGBA"
    assert round(out.info["dpi"][0]) == 300
    assert out.info.get("icc_profile")
    rep = json.loads(r.headers["x-normalize-report"])
    assert rep["undersized"] is False
    assert out.getpixel((0, 539))[3] == 0  # transparent padding


def test_normalize_never_upscales():
    canvas, rep = normalize_image(art(), 4500, 5400)
    assert canvas.size == (4500, 5400)
    assert rep["undersized"] is True and rep["upscaled"] is False
    # trimmed art keeps its pixel size (400x200)
    assert rep["artSize"] == (400, 200)


def test_rejects_non_images():
    r = client.post("/inspect", files={"file": ("a.png", b"not an image", "image/png")})
    assert r.status_code == 400


def test_token_required_when_configured(monkeypatch):
    monkeypatch.setenv("IMAGING_SERVICE_TOKEN", "s3cret")
    r = client.post("/inspect", files={"file": ("a.png", png_bytes(art()), "image/png")})
    assert r.status_code == 401
    r = client.post("/inspect", files={"file": ("a.png", png_bytes(art()), "image/png")}, headers={"authorization": "Bearer s3cret"})
    assert r.status_code == 200
