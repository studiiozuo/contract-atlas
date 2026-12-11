# syntax=docker/dockerfile:1
FROM python:3.12-slim

# Build with --build-arg WITH_WHISPER=1 to include faster-whisper (POST /transcribe).
# Model weights are downloaded on first use unless WHISPER_MODEL_DIR points at a pre-populated dir.
ARG WITH_WHISPER=0

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    MEDIA_ROOT=/media \
    FFMPEG_TIMEOUT_SECONDS=900 \
    RENDER_PRESET=veryfast

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg fonts-inter fonts-dejavu-core fontconfig \
    && fc-cache -f \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt ./
RUN pip install -r requirements.txt opencv-python-headless \
    && if [ "$WITH_WHISPER" = "1" ]; then pip install faster-whisper; fi

COPY app ./app

RUN useradd --system --create-home --uid 10001 video \
    && mkdir -p /media \
    && chown -R video:video /media
USER video

VOLUME ["/media"]
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
