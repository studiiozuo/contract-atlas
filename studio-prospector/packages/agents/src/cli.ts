// Phase 3: `pnpm agents run --icp "..." --location "..." --limit 25`
// Orchestrator runs Scout → Researcher → Scorer → Copywriter with concurrency, retries and a cost cap.
console.log("agents: scaffold only (Phase 3). Args:", process.argv.slice(2).join(" ") || "(none)");
