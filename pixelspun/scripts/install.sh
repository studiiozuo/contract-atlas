#!/usr/bin/env bash
# Install the PixelSpun worker on an Ubuntu/Debian host (CPU or NVIDIA GPU).
# usage: sudo bash scripts/install.sh [--local-ai]
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
apt-get update -y
apt-get install -y ffmpeg python3 python3-venv python3-pip fonts-inter libsndfile1
python3 -m venv /opt/pixelspun-venv
/opt/pixelspun-venv/bin/pip install --upgrade pip
/opt/pixelspun-venv/bin/pip install -r "$HERE/backend/requirements.txt"
if [[ "${1:-}" == "--local-ai" ]]; then
  /opt/pixelspun-venv/bin/pip install -r "$HERE/backend/requirements-local-ai.txt"
fi
mkdir -p /etc/pixelspun /var/lib/pixelspun
if [[ ! -f /etc/pixelspun/pixelspun.env ]]; then
  cp "$HERE/.env.example" /etc/pixelspun/pixelspun.env
  TOKEN=$(python3 -c "import secrets;print(secrets.token_urlsafe(40))")
  SECRET=$(python3 -c "import secrets;print(secrets.token_urlsafe(48))")
  sed -i "s|^PIXELSPUN_API_TOKEN=.*|PIXELSPUN_API_TOKEN=$TOKEN|; s|^PIXELSPUN_SECRET_KEY=.*|PIXELSPUN_SECRET_KEY=$SECRET|" /etc/pixelspun/pixelspun.env
  chmod 600 /etc/pixelspun/pixelspun.env
  echo "API token (paste into WordPress → Settings → PixelSpun): $TOKEN"
fi
cat > /etc/systemd/system/pixelspun.service <<UNIT
[Unit]
Description=PixelSpun Music Video worker (FastAPI + production agents)
After=network-online.target
[Service]
EnvironmentFile=/etc/pixelspun/pixelspun.env
WorkingDirectory=$HERE/backend
ExecStart=/opt/pixelspun-venv/bin/uvicorn pixelspun.api:app --host 127.0.0.1 --port 8787 --proxy-headers
Restart=always
User=root
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now pixelspun
cd "$HERE/backend" && set -a && . /etc/pixelspun/pixelspun.env && set +a && /opt/pixelspun-venv/bin/python -c "from pixelspun import db; print('migrations:', db.migrate())"
echo "Worker running on 127.0.0.1:8787 — put it behind HTTPS (Caddy/nginx/Cloudflare Tunnel). See docs/DEPLOYMENT.md"
