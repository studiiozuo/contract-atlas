import os
import sys
import tempfile
from pathlib import Path

_tmp = tempfile.mkdtemp(prefix="pixelspun-test-")
os.environ["PIXELSPUN_DATA"] = _tmp
os.environ["PIXELSPUN_OFFLINE"] = "1"            # no network generation in CI: procedural provider only
os.environ["PIXELSPUN_WHISPER_MODEL"] = os.environ.get("PIXELSPUN_TEST_WHISPER", "tiny")
os.environ["PIXELSPUN_API_TOKEN"] = "test-token"
os.environ["PIXELSPUN_EMBEDDED_WORKER"] = "0"
os.environ["PIXELSPUN_PUBLIC_URL"] = "http://testserver"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))

import pytest  # noqa: E402


@pytest.fixture(scope="session")
def song_file():
    from make_test_song import make
    p = Path(_tmp) / "fixture_song.mp3"
    if not p.exists():
        make(p, bars=8, bpm=96)  # ~21 s synthetic test signal
    return p


@pytest.fixture(scope="session")
def migrated():
    from pixelspun import config, db
    config.ensure_dirs()
    db.migrate()
    return True
