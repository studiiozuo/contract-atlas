/**
 * Mounts the Nexus VFX on [data-nx-fx] canvases, ULTRA tier only.
 *   data-nx-fx="hero"     → crimson + blue energy fields and quantum bubbles behind Z / tub / J
 *   data-nx-fx="network"  → AI workforce energy network (labelled DEMO in the page)
 * Switching tier away from ULTRA disposes everything; nothing is left running.
 */
import { NexusEngine } from "./engine";
import { BlueEnergyField, CrimsonEnergyField, EnergyNetwork, QuantumBubbles } from "./components";

const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const engines = new Map<HTMLCanvasElement, NexusEngine>();

const WORKFORCE = {
  nodes: [
    { id: "founder", x: 0, y: 0, color: "#F7EEE4" },
    { id: "design", x: -3.4, y: 1.7, color: "#FF7A45" }, { id: "marketing", x: -1.2, y: 2.4, color: "#E7B65E" },
    { id: "sales", x: 1.2, y: 2.4, color: "#E7B65E" }, { id: "media", x: 3.4, y: 1.7, color: "#FF7A45" },
    { id: "finance", x: -3.4, y: -1.7, color: "#E7B65E" }, { id: "fulfillment", x: -1.2, y: -2.4, color: "#FF7A45" },
    { id: "operations", x: 1.2, y: -2.4, color: "#E7B65E" },
  ],
  links: ["design", "marketing", "sales", "media", "finance", "fulfillment", "operations"].map((id) => ["founder", id] as [string, string]),
};

function mount(c: HTMLCanvasElement) {
  if (engines.has(c)) return;
  const e = new NexusEngine(c);
  if (c.dataset.nxFx === "hero") {
    e.add(CrimsonEnergyField()).add(BlueEnergyField()).add(new QuantumBubbles());
  } else if (c.dataset.nxFx === "network") {
    e.add(new EnergyNetwork(WORKFORCE.nodes, WORKFORCE.links));
  }
  engines.set(c, e);
  c.classList.add("is-on");
}
function unmountAll() {
  engines.forEach((e, c) => { e.dispose(); c.classList.remove("is-on"); });
  engines.clear();
}
function sync() {
  const on = root.dataset.tier === "ultra" && !reduced.matches;
  if (!on) return unmountAll();
  document.querySelectorAll<HTMLCanvasElement>("canvas[data-nx-fx]").forEach(mount);
}

document.addEventListener("bc:tier", sync);
reduced.addEventListener?.("change", sync);
if (document.readyState === "complete") sync(); else addEventListener("load", sync, { once: true });
