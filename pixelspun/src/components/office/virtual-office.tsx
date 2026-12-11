"use client";

import { useEffect, useRef, useState, type JSX } from "react";

import type { OfficeScene } from "./office-scene";
import {
  DEPARTMENT_NAMES,
  OFFICE_LEVEL_NAMES,
  STATUS_LABELS,
  clampLevel,
  type OfficeAgent,
  type VirtualOfficeProps,
} from "./office-types";

export type { AgentStatus, DepartmentKey, OfficeAgent, VirtualOfficeProps } from "./office-types";
export { DEPARTMENT_NAMES } from "./office-types";

const STATUS_COLORS: Record<OfficeAgent["status"], string> = {
  IDLE: "#8796AC",
  RESEARCHING: "#39F5AC",
  ANALYZING: "#38BDF8",
  PROCESSING: "#39F5AC",
  RENDERING: "#38BDF8",
  REVIEWING: "#38BDF8",
  WAITING_FOR_APPROVAL: "#FBBF24",
  PUBLISHING: "#38BDF8",
  RECONCILING: "#FBBF24",
  BLOCKED: "#8796AC",
  FAILED: "#F87171",
  COMPLETED: "#39F5AC",
};

/**
 * Plain HTML fallback used when WebGL / canvas initialisation fails.
 * Shows exactly the reported data, nothing simulated.
 */
export function OfficeFallback({
  agents,
  officeLevel,
  officeName,
  demoMode,
  onSelectAgent,
  selectedKey,
}: Pick<VirtualOfficeProps, "agents" | "officeLevel" | "officeName" | "demoMode" | "onSelectAgent" | "selectedKey">): JSX.Element {
  const level = clampLevel(officeLevel);
  return (
    <div
      style={{
        background: "#080D17",
        color: "#F4F7FA",
        border: "1px solid #26354A",
        borderRadius: 8,
        padding: 12,
        fontFamily: "JetBrains Mono, ui-monospace, monospace",
        fontSize: 12,
      }}
    >
      <div style={{ fontWeight: 700 }}>{officeName}</div>
      <div style={{ color: "#39F5AC", marginBottom: 8 }}>
        Level {level} · {OFFICE_LEVEL_NAMES[level]}
      </div>
      {demoMode ? (
        <div style={{ color: "#FBBF24", fontWeight: 700, marginBottom: 8 }}>
          DEMONSTRATION MODE — statuses below are as reported; animation unavailable
        </div>
      ) : null}
      <div style={{ color: "#8796AC", marginBottom: 8 }}>Office view unavailable (graphics could not start). Agent list:</div>
      {agents.length === 0 ? (
        <div style={{ color: "#8796AC" }}>No agents reported yet.</div>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 4 }}>
          {agents.map((a) => (
            <li key={a.key}>
              <button
                type="button"
                onClick={() => onSelectAgent(a.key)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  background: selectedKey === a.key ? "#16223A" : "#111A2B",
                  color: "inherit",
                  border: `1px solid ${selectedKey === a.key ? "#39F5AC" : "#26354A"}`,
                  borderRadius: 6,
                  padding: "6px 8px",
                  cursor: "pointer",
                  font: "inherit",
                }}
              >
                <span style={{ fontWeight: 700 }}>{a.name}</span>{" "}
                <span style={{ color: "#8796AC" }}>
                  · {a.role} · {DEPARTMENT_NAMES[a.department] ?? a.department}
                </span>
                <br />
                <span style={{ color: STATUS_COLORS[a.status] }}>
                  {STATUS_LABELS[a.status] ?? a.status}
                  {a.paused ? " (paused)" : ""}
                </span>
                {a.currentTask ? <span style={{ color: "#8796AC" }}> — {a.currentTask}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function VirtualOffice(props: VirtualOfficeProps): JSX.Element {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OfficeScene | null>(null);
  const propsRef = useRef<VirtualOfficeProps>(props);
  const [failed, setFailed] = useState(false);

  // Keep latest props available to the async init and push updates to the scene
  // without recreating the Pixi Application.
  useEffect(() => {
    propsRef.current = props;
    sceneRef.current?.update(props);
  }, [props]);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host || typeof window === "undefined") return;
    let disposed = false;
    let scene: OfficeScene | null = null;

    (async () => {
      try {
        // Dynamic import keeps pixi.js (which touches window) out of SSR.
        const mod = await import("./office-scene");
        if (disposed) return;
        const created = await mod.createOfficeScene(host, {
          onSelect: (key) => propsRef.current.onSelectAgent(key),
          tooltip: tooltipRef.current,
        });
        // Strict-mode double mount / unmount during async init: tear down the late instance.
        if (disposed) {
          created.destroy();
          return;
        }
        scene = created;
        sceneRef.current = created;
        created.update(propsRef.current);
      } catch (err) {
        if (!disposed) {
          console.error("[VirtualOffice] failed to initialise renderer", err);
          setFailed(true);
        }
      }
    })();

    return () => {
      disposed = true;
      if (scene) {
        scene.destroy();
        if (sceneRef.current === scene) sceneRef.current = null;
        scene = null;
      }
    };
  }, []);

  if (failed) {
    return (
      <OfficeFallback
        agents={props.agents}
        officeLevel={props.officeLevel}
        officeName={props.officeName}
        demoMode={props.demoMode}
        onSelectAgent={props.onSelectAgent}
        selectedKey={props.selectedKey}
      />
    );
  }

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        aspectRatio: "16 / 10",
        background: "#080D17",
        overflow: "hidden",
        borderRadius: 8,
      }}
      role="img"
      aria-label={`${props.officeName} virtual office, level ${clampLevel(props.officeLevel)}, ${props.agents.length} agents${
        props.demoMode ? " (demonstration mode, simulated activity)" : ""
      }`}
    >
      <div ref={canvasHostRef} style={{ position: "absolute", inset: 0 }} />
      <div
        ref={tooltipRef}
        style={{
          display: "none",
          position: "absolute",
          left: 0,
          top: 0,
          transform: "translate(-50%, -100%)",
          maxWidth: 220,
          padding: "6px 8px",
          background: "rgba(8, 13, 23, 0.94)",
          border: "1px solid #26354A",
          borderRadius: 6,
          fontFamily: "JetBrains Mono, ui-monospace, monospace",
          fontSize: 11,
          lineHeight: 1.35,
          pointerEvents: "none",
          zIndex: 2,
          whiteSpace: "normal",
        }}
      />
    </div>
  );
}
