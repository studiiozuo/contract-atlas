"""``python -m zuo_services <command> ...`` dispatcher."""
from __future__ import annotations

import importlib
import sys

COMMANDS = {
    "models": "procedural", "workflows": "workflow", "validate": "validation", "images": "images",
    "video": "video", "manifest": "manifest", "report": "reports",
}


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] not in COMMANDS:
        print("usage: python -m zuo_services {" + ",".join(COMMANDS) + "} [args]")
        return 2
    mod = importlib.import_module(f"zuo_services.{COMMANDS[sys.argv[1]]}")
    return mod.main(sys.argv[2:]) or 0


if __name__ == "__main__":
    sys.exit(main())
