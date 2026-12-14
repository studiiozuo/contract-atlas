import os
import sys
import tempfile
from pathlib import Path

# Isolated data dir + no network + no background worker, set before any ipradar import.
_TMP = tempfile.mkdtemp(prefix="ipradar-test-")
os.environ["IPR_DATA_DIR"] = _TMP
os.environ["IPR_OFFLINE"] = "1"
os.environ["IPR_EMBEDDED_WORKER"] = "0"
os.environ.pop("ANTHROPIC_API_KEY", None)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
