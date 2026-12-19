# PixelSpun OS redesign — testing report

_19 December 2026 · branch `claude/pixelspun-os-redesign` · baseline tag `backup/pre-pixelspun-os` (commit 2740318)_

## Summary

| Check | Before | After |
|---|---|---|
| TypeScript (`tsc --noEmit`) | clean | clean |
| Unit / flow / migration tests (Vitest) | 74 / 74 | 74 / 74 |
| End-to-end (Playwright) | 9 / 9 | 20 / 20 (+11 new OS interaction tests; one phone test is skipped by design on the desktop project) |
| Production build (`next build`) | — | succeeds |
| Accessibility (axe-core 4, WCAG 2.0/2.1 A + AA + best practice) | not scanned on the old UI. The first scan of the redesign found violations on all 7 routes scanned, mostly in pre-existing forms | **0 violations on 36 page/device checks** (18 routes × desktop + iPhone) |
| Horizontal overflow | 0 | 0 on every route at 1440, 1280, iPad landscape, iPad portrait and iPhone 15 Pro |
| Console errors | 0 | 0 (one dnd-kit hydration-id mismatch found and fixed during QA) |

## Functional coverage (`e2e/os.spec.ts`, `e2e/mobile.spec.ts`)

- Command palette: Ctrl+K opens; typing filters; Enter navigates; the bar button opens it; Escape closes it.
- Command palette runs a real action (mark all notifications read) and the server state changes (unread → 0).
- Notification center opens as a modal dialog and closes on Escape.
- Bento: keyboard reorder via a focused grip; the order **persists across reload**; *Reset layout* restores the default order.
- Bento: mouse drag and drop moves a card onto the target under the pointer.
- Bento: the context menu resizes a card (Half → Full width); the size **persists across reload**; keyboard resize on the corner handle.
- Bento: Expand opens the detail panel; Escape closes it.
- Timeline range toggle (24h/7d/30d) updates `aria-checked`; hovering the revenue chart shows its tooltip.
- Sidebar collapses with the button and with ⌘B/Ctrl+B; the preference persists across reload.
- Every one of the 16 sidebar links navigates, renders an `h1` and marks itself `aria-current="page"`.
- Phone: the floating bottom bar marks the active tab; *More* opens a sheet with all 16 sections plus the storefront and Contract Atlas (18 links); choosing one navigates and closes the sheet; bar touch targets are ≥ 44 px.
- Existing regression suite unchanged and green: demo seeding through the real engine, all 16 sections render, approval workflow, compliance gate, emergency stop, live-enable gate, storefront → portal.

## Accessibility fixes made during QA

New code: the animated counter now exposes its final value as screen-reader text (`aria-label` on a `span` is invalid), and the command bar is a `<header>` landmark.
Pre-existing issues fixed along the way: 15 form fields now have associated labels (`c-forms.tsx`); 9 selects and 1 date input have accessible names; 14 scrollable tables, logs and the HQ floor are keyboard-focusable regions; one empty table header now has screen-reader text; the storefront and portal have a `<main>` landmark.
Other measures: a skip link, visible focus rings, focus trap and return in every dialog, keyboard alternatives for drag and resize, `aria-live` announcements for layout moves, and reduced-motion support.

## Performance (production build, local server, seeded demo)

| Route | Desktop load | Desktop FCP | iPhone load | iPhone FCP |
|---|---|---|---|---|
| `/workforce` (first, cold) | 555 ms | 516 ms | 213 ms | 168 ms |
| Other workforce routes | 58–120 ms | — | 59–126 ms | — |

Server response times are 10–150 ms. Animations are 200–350 ms (page 260 ms, menus 200 ms, panels 280 ms, counters 350 ms).
FCP is not reported for warm same-tab navigations.

## Visual review

Screenshots in [`docs/pixelspun-os/`](pixelspun-os/): desktop 1440, MacBook 1280, iPad landscape and portrait, iPhone 15 Pro, plus command palette, expanded panel, Customize mode with context menu, collapsed rail, iPhone More sheet and iPhone notifications. Before shots are prefixed `before-`.
Issues found and fixed in review:

- Timeline Y-axis labels were clipped.
- Negative currency read `$-200`; it now reads `-$200`.
- The HQ card overflowed.
- Small tiles rendered six per row at 1280 px (CSS specificity).
- In Customize mode, card controls covered tile labels.
- The phone KPI stack was too long; small tiles now pair up two per row.
- The phone toolbar and briefing header wrapped awkwardly.

## Not verified here

- Real haptics: `navigator.vibrate` is exercised only on Android browsers; iOS Safari has no web haptics API, so it is a silent no-op there.
- Real devices: tested with Playwright device emulation (Chromium), not physical iPhone or iPad hardware or Safari/WebKit.
- Live credentials (Supabase, xAI, Stripe, Redis) remain untested in this environment, as before. The redesign touched no backend code.
