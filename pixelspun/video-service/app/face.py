"""Optional OpenCV face detection used by crop mode "face"."""

from __future__ import annotations

import importlib.util
import os
from typing import Optional

CASCADE_NAME = "haarcascade_frontalface_default.xml"


def opencv_available() -> bool:
    return importlib.util.find_spec("cv2") is not None


def cascade_path() -> Optional[str]:
    env = os.environ.get("FACE_CASCADE_PATH")
    if env:
        return env if os.path.isfile(env) else None
    if not opencv_available():
        return None
    try:
        import cv2  # type: ignore

        base = getattr(getattr(cv2, "data", None), "haarcascades", None)
    except Exception:
        return None
    if base:
        p = os.path.join(base, CASCADE_NAME)
        if os.path.isfile(p):
            return p
    return None


def face_detection_available() -> bool:
    return cascade_path() is not None


def detect_x_center(path: str, start: float, end: float, samples: int = 8) -> Optional[float]:
    """Return the area-weighted horizontal face centre (0..1) over sampled frames, or None."""
    cp = cascade_path()
    if not cp:
        return None
    try:
        import cv2  # type: ignore
    except Exception:
        return None
    clf = cv2.CascadeClassifier(cp)
    if clf.empty():
        return None
    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        return None
    total_w = 0.0
    acc = 0.0
    try:
        for i in range(samples):
            t = start + (end - start) * (i + 0.5) / samples
            cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000.0)
            ok, frame = cap.read()
            if not ok or frame is None:
                continue
            h, w = frame.shape[:2]
            scale = 480.0 / w if w > 480 else 1.0
            small = cv2.resize(frame, (int(w * scale), int(h * scale))) if scale != 1.0 else frame
            gray = cv2.equalizeHist(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY))
            faces = clf.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(24, 24))
            for (fx, fy, fw, fh) in faces:
                area = float(fw * fh)
                acc += area * (fx + fw / 2.0) / small.shape[1]
                total_w += area
    finally:
        cap.release()
    if total_w <= 0:
        return None
    return min(max(acc / total_w, 0.0), 1.0)
