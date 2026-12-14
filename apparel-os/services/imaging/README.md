# Imaging service (FastAPI + Pillow)

Optional companion service. When `IMAGING_SERVICE_URL` is set in the Next.js app, artwork imported into a design
(**Design → Import artwork**, e.g. a Higgsfield-generated graphic) is normalised here first: converted to sRGB RGBA,
trimmed, fitted (never upscaled) and padded onto the garment print area's exact pixel canvas at 300 DPI. Without
the service the app accepts only 8-bit RGBA PNGs and writes the 300-DPI metadata itself.

```bash
pip install -r requirements.txt
uvicorn app:app --port 8000            # IMAGING_SERVICE_TOKEN=… to require a bearer token
python -m pytest -q                    # tests
docker build -t gt-imaging . && docker run -p 8000:8000 gt-imaging
```
