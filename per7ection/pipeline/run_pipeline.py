#!/usr/bin/env python3
"""Coordinator: runs project.manifest.json tasks in dependency order (topological), one agent per
task, and records status/timings to docs/test-results/pipeline-run.json.

  python3 pipeline/run_pipeline.py              # everything
  python3 pipeline/run_pipeline.py renders      # one task + everything it needs
  python3 pipeline/run_pipeline.py --skip backup  # reuse the existing backup
"""
import json, pathlib, subprocess, sys, time, datetime as dt

ROOT = pathlib.Path(__file__).resolve().parents[1]
M = json.loads((ROOT / "project.manifest.json").read_text())
tasks = {t["id"]: t for t in M["tasks"]}


def order(targets: list[str]) -> list[str]:
    seen, out = set(), []

    def visit(t: str, stack=()):
        if t in stack:
            raise SystemExit(f"dependency cycle: {' -> '.join(stack + (t,))}")
        if t in seen:
            return
        for d in tasks[t]["needs"]:
            visit(d, stack + (t,))
        seen.add(t); out.append(t)
    for t in targets:
        visit(t)
    return out


def main() -> None:
    args = sys.argv[1:]
    skip = set(args[args.index("--skip") + 1].split(",")) if "--skip" in args else set()
    targets = [a for a in args if not a.startswith("--") and a not in skip] or list(tasks)
    plan = order(targets)
    log, bg = [], []
    for tid in plan:
        t = tasks[tid]
        if tid in skip:
            log.append({"task": tid, "status": "skipped"}); continue
        print(f"[{t['agent']}] {tid}: {t['run']}")
        t0 = time.time()
        if t.get("background"):
            bg.append(subprocess.Popen(t["run"], shell=True, cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
            time.sleep(1.5); log.append({"task": tid, "agent": t["agent"], "status": "started"}); continue
        rc = subprocess.run(t["run"], shell=True, cwd=ROOT).returncode
        log.append({"task": tid, "agent": t["agent"], "status": "ok" if rc == 0 else f"failed ({rc})", "seconds": round(time.time() - t0, 1)})
        if rc != 0:
            print(f"  ! {tid} failed - stopping (downstream tasks depend on it)"); break
    for p in bg:
        p.terminate()
    out = ROOT / "docs/test-results"; out.mkdir(parents=True, exist_ok=True)
    (out / "pipeline-run.json").write_text(json.dumps({"run_utc": dt.datetime.now(dt.timezone.utc).isoformat(), "plan": plan, "log": log}, indent=1))
    print(json.dumps(log, indent=1))


if __name__ == "__main__":
    main()
