"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  Contact,
  AgentId,
  AgentState,
  Business,
  BusinessDetails,
  DataMode,
  Filters,
  LatLng,
  PipelineStage,
  SearchParams,
  SortKey,
  UsageSnapshot,
  WebsiteCheck,
} from "../types";
import { DEFAULT_FILTERS } from "../types";
import type { Campaign, ManualAssessment } from "../scoring";
import type { Plan } from "../commander/schema";

export type AgentRuntime = {
  state: AgentState;
  task: string;
  progress: number;
  completed: number;
  feed: { at: number; text: string }[];
};

export type LogEntry = { id: string; at: number; agent: AgentId; text: string; level: "info" | "warn" | "error" | "success" };

export type ScanState = {
  id: string;
  status: "idle" | "planning" | "awaiting_approval" | "running" | "done" | "failed" | "cancelled";
  mode: DataMode;
  params?: SearchParams;
  tilesTotal: number;
  tilesDone: number;
  requestsPlanned: number;
  requestsMade: number;
  cachedHits: number;
  cappedRequests: number;
  outsideRadiusDropped: number;
  duplicatesDropped: number;
  fallbacks: string[];
  errors: string[];
  activeTile?: { center: LatLng; radiusM: number };
  estimatedCost: number;
  startedAt?: number;
  finishedAt?: number;
  summary?: string;
};

export type SavedRef = {
  placeId: string;
  source: "google" | "demo";
  stage: PipelineStage;
  favorite: boolean;
  campaignIds: string[];
  savedAt: string;
  updatedAt: string;
  contactedAt?: string;
  /** User-entered label. For demo records the synthetic name is stored. Google names
   * are never stored — they are fetched again when needed. */
  label?: string;
};

export type Note = { id: string; placeId: string; text: string; at: string };

export type SavedSearch = { id: string; name: string; params: SearchParams; filters: Filters; at: string };

export type PendingApproval = {
  id: string;
  title: string;
  plan?: Plan;
  params: SearchParams;
  filters?: Partial<Filters>;
  requests: number;
  estimatedCost: number;
  needsBudgetApproval: boolean;
  reason?: string;
  overBy: number;
  notes: string[];
};

export type Status = {
  places: boolean;
  mapsBrowserKey: boolean;
  mapId: boolean;
  anthropic: boolean;
  anthropicModel: string | null;
  supabase: boolean;
  supabaseAdmin: boolean;
};

const AGENTS: AgentId[] = ["commander", "scout", "atlas", "hunter", "analyst", "archivist"];
const freshAgents = (): Record<AgentId, AgentRuntime> =>
  Object.fromEntries(AGENTS.map((a) => [a, { state: "idle", task: "Standing by", progress: 0, completed: 0, feed: [] }])) as unknown as Record<AgentId, AgentRuntime>;

export const emptyScan = (): ScanState => ({
  id: "",
  status: "idle",
  mode: "demo",
  tilesTotal: 0,
  tilesDone: 0,
  requestsPlanned: 0,
  requestsMade: 0,
  cachedHits: 0,
  cappedRequests: 0,
  outsideRadiusDropped: 0,
  duplicatesDropped: 0,
  fallbacks: [],
  errors: [],
  estimatedCost: 0,
});

export const DEFAULT_CENTER: { label: string; center: LatLng } = { label: "Chino, CA", center: { lat: 34.0122, lng: -117.6889 } };

type UI = {
  leftOpen: boolean;
  rightOpen: boolean;
  agentsOpen: boolean;
  mapType: "roadmap" | "satellite";
  fullscreen: boolean;
  settingsOpen: boolean;
  settingsTab: string;
  pipelineOpen: boolean;
  helpOpen: boolean;
  compareOpen: boolean;
  mobileTab: "map" | "filters" | "results" | "agents";
  commandFocusNonce: number;
  searchFocusNonce: number;
  recenterNonce: number;
};

export type AppState = {
  // persisted preferences
  mode: DataMode;
  theme: "dark" | "light";
  reducedMotion: "system" | "on" | "off";
  fieldLevel: "basic" | "contact";
  loadCardPhotos: boolean;
  useAi: boolean;
  retentionDays: number;
  pixelspun: boolean;
  activeCampaignId: string | null;
  // persisted user data
  params: SearchParams;
  filters: Filters;
  sort: SortKey;
  refs: Record<string, SavedRef>;
  notes: Note[];
  /** User-entered owner/email per place ID. */
  contacts: Record<string, Contact>;
  assessments: Record<string, ManualAssessment>;
  campaigns: Campaign[];
  savedSearches: SavedSearch[];
  history: { at: string; label: string; params: SearchParams; results: number; mode: DataMode }[];
  // session-only (Google content stays in memory)
  query: string;
  businesses: Business[];
  details: Record<string, BusinessDetails>;
  checks: Record<string, WebsiteCheck>;
  research: Record<string, { summary: string; strengths: string[]; gaps: string[]; nextSteps: string[]; generator: string; at: string }>;
  newIds: Record<string, number>;
  selectedId: string | null;
  hoveredId: string | null;
  detailOpen: boolean;
  mapCenter: LatLng;
  mapZoom: number;
  userLocation: LatLng | null;
  geoStatus: "unknown" | "prompting" | "granted" | "denied" | "unavailable";
  scan: ScanState;
  agents: Record<AgentId, AgentRuntime>;
  log: LogEntry[];
  pending: PendingApproval | null;
  usage: UsageSnapshot | null;
  status: Status | null;
  ui: UI;
  user: { id: string; email?: string } | null;
};

export const useStore = create<AppState>()(
  persist(
    (): AppState => ({
      mode: "demo",
      theme: "dark",
      reducedMotion: "system",
      fieldLevel: "contact",
      loadCardPhotos: false,
      useAi: true,
      retentionDays: 90,
      pixelspun: true,
      activeCampaignId: null,
      params: { locationLabel: DEFAULT_CENTER.label, center: DEFAULT_CENTER.center, radiusMiles: 3, categoryIds: ["plumbers", "electricians", "roofers"], customKeywords: [] },
      filters: DEFAULT_FILTERS,
      sort: "distance",
      refs: {},
      notes: [],
      contacts: {},
      assessments: {},
      campaigns: [],
      savedSearches: [],
      history: [],
      query: "",
      businesses: [],
      details: {},
      checks: {},
      research: {},
      newIds: {},
      selectedId: null,
      hoveredId: null,
      detailOpen: false,
      mapCenter: DEFAULT_CENTER.center,
      mapZoom: 12,
      userLocation: null,
      geoStatus: "unknown",
      scan: emptyScan(),
      agents: freshAgents(),
      log: [],
      pending: null,
      usage: null,
      status: null,
      ui: {
        leftOpen: true,
        rightOpen: true,
        agentsOpen: true,
        mapType: "roadmap",
        fullscreen: false,
        settingsOpen: false,
        settingsTab: "general",
        pipelineOpen: false,
        helpOpen: false,
        compareOpen: false,
        mobileTab: "map",
        commandFocusNonce: 0,
        searchFocusNonce: 0,
        recenterNonce: 0,
      },
      user: null,
    }),
    {
      name: "localradar-v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        mode: s.mode,
        theme: s.theme,
        reducedMotion: s.reducedMotion,
        fieldLevel: s.fieldLevel,
        loadCardPhotos: s.loadCardPhotos,
        useAi: s.useAi,
        retentionDays: s.retentionDays,
        pixelspun: s.pixelspun,
        activeCampaignId: s.activeCampaignId,
        params: s.params,
        filters: s.filters,
        sort: s.sort,
        refs: s.refs,
        notes: s.notes,
        contacts: s.contacts,
        assessments: s.assessments,
        campaigns: s.campaigns,
        savedSearches: s.savedSearches,
        history: s.history,
        ui: { leftOpen: s.ui.leftOpen, rightOpen: s.ui.rightOpen, agentsOpen: s.ui.agentsOpen, mapType: s.ui.mapType },
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        return { ...current, ...p, filters: { ...DEFAULT_FILTERS, ...p.filters }, ui: { ...current.ui, ...(p.ui ?? {}) }, mapCenter: p.params?.center ?? current.mapCenter };
      },
    },
  ),
);

export const set = useStore.setState;
export const get = useStore.getState;

/** Save (or clear, when both fields are empty) the user's own contact for a place. */
export function setContact(placeId: string, c: { ownerName?: string; email?: string }) {
  const ownerName = c.ownerName?.trim().slice(0, 120) || undefined;
  const email = c.email?.trim().slice(0, 254) || undefined;
  set((s) => {
    const contacts = { ...s.contacts };
    if (!ownerName && !email) delete contacts[placeId];
    else contacts[placeId] = { placeId, ownerName, email, updatedAt: new Date().toISOString() };
    return { contacts };
  });
}

export function setUI(patch: Partial<UI>) {
  set((s) => ({ ui: { ...s.ui, ...patch } }));
}

let logSeq = 0;
export function log(agent: AgentId, text: string, level: LogEntry["level"] = "info") {
  const at = Date.now();
  set((s) => ({
    log: [{ id: `${at}-${logSeq++}`, at, agent, text, level }, ...s.log].slice(0, 300),
    agents: { ...s.agents, [agent]: { ...s.agents[agent], feed: [{ at, text }, ...s.agents[agent].feed].slice(0, 6) } },
  }));
}

const idleTimers: Partial<Record<AgentId, ReturnType<typeof setTimeout>>> = {};

export function agent(id: AgentId, patch: Partial<Omit<AgentRuntime, "feed" | "completed">> & { complete?: boolean }) {
  clearTimeout(idleTimers[id]);
  set((s) => {
    const cur = s.agents[id];
    const next: AgentRuntime = {
      ...cur,
      ...patch,
      completed: cur.completed + (patch.complete ? 1 : 0),
      progress: patch.progress ?? (patch.state === "completed" ? 1 : cur.progress),
    };
    return { agents: { ...s.agents, [id]: next } };
  });
  const st = patch.state;
  if (st === "completed" || st === "failed") {
    idleTimers[id] = setTimeout(() => {
      if (get().agents[id].state === st) set((s) => ({ agents: { ...s.agents, [id]: { ...s.agents[id], state: "idle", task: "Standing by", progress: 0 } } }));
    }, st === "failed" ? 15_000 : 7_000);
  }
}

export function resetAgents() {
  set({ agents: freshAgents() });
}
