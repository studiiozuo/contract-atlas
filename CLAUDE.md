@AGENTS.md

# UI/UX standard: PixelSpun OS (mandatory for all PixelSpun / workforce UI)

Every dashboard, page or component under `/workforce` (and any new PixelSpun dashboard) is built on **PixelSpun OS**.
Read `docs/PIXELSPUN_OS.md` before writing or restyling UI. Rules:

- **Use the library.** Import from `@/components/os` (GlassCard, MetricCard, ExecutiveBriefing, AgentStatusCard,
  TimelineChart, RevenueChart, ProgressTracker, ActivityFeed, CommandPalette, FloatingNavigation, ExpandablePanel,
  BentoGrid, NotificationCenter, ContextMenu, Skeleton, toast, haptic). Extend it there rather than one-off styling.
- **Use tokens, never raw hex in components.** Colours are `os-*` Tailwind tokens (`bg-os-bg`, `text-os-text2`,
  `text-os-accent`, `text-os-success`, …) defined in `src/app/globals.css` and mirrored in `src/components/os/tokens.ts`.
  Change both together. `pw-*` classes are legacy aliases; don't add new uses. Text on light fills uses `text-os-ink`.
- **Look:** dark glass (`.os-glass`), 24 px card radius, titanium hairlines, Geist, large tabular numerals
  (`.os-metric`), one accent (#A5B4FC). No neon, glows, generic template styling or decorative effects.
- **Layout:** dashboards are `BentoGrid` widgets (12 / 6 / 2 columns) with a versioned `layoutKey`. New sections are
  registered in `src/components/os/nav.ts` so they appear in the rail, the phone More sheet and the command palette.
- **Motion:** 200–350 ms, ease `[0.22, 1, 0.36, 1]`, honour `prefers-reduced-motion`.
- **Responsive:** must work at 1440, 1280, iPad landscape/portrait and iPhone (390 px) with no horizontal overflow;
  touch targets ≥ 44 px on coarse pointers (`pointer-coarse:` variants); inputs 16 px on touch.
- **Accessibility:** labelled controls, dialogs via `useDialog` (focus trap, Escape, focus return), keyboard paths
  for drag/resize, focusable scroll regions. Keep `axe` at zero violations.
- **Truthful data:** never show fabricated figures. Missing data is `—`; demo output is tagged SIMULATED;
  projections are FORECAST/ESTIMATE; revenue = verified collected payments only.
- **Verify:** `npm run typecheck && npm test && npm run test:e2e` (`e2e/os.spec.ts` covers the OS interactions).
