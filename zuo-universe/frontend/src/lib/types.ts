export interface Img { url: string; width: number; height: number; alt: string }

export interface Environment {
  key: string; slug: string; title: string; kicker: string; summary: string;
  portal: number; index: string; url: string;
}

export interface Item {
  id: number; slug: string; title: string; excerpt: string; url: string; image: Img | null;
  [field: string]: unknown;
}

export interface Economics {
  inputs: { duration: number; hours: number; cost: number; revenue: number; episodes: number };
  runtime_seconds: number; hours: number; expenses: number; revenue: number;
  contribution: number; margin: number; note: string;
}

export interface WorkflowNode { id: string; label: string; kind: 'agent' | 'service' | 'human'; category?: string; reality?: string; system?: string }
export interface WorkflowEdge { from: string; to: string; label?: string }
export interface Workflows {
  version: number;
  network: { nodes: WorkflowNode[]; edges: WorkflowEdge[] };
  simulation: { stages: SimStage[]; tasks: SimTask[] };
}
export interface SimStage { id: string; label: string; agent: string; qa?: boolean }
export interface SimTask { id: string; stage: string; label: string; minutes: number; cost: number; depends: string[]; agent: string; qaGate?: boolean }

export interface Universe {
  site: { name: string; title: string; tagline: string; disciplines: string; home: string; theme: string };
  experience: { intro: boolean; introSeconds: number; introOnce: boolean; quality: Quality | 'auto'; particles: number; accent: string; sceneEnabled: boolean };
  environments: Environment[];
  current: string;
  economics: Economics;
  showScores: boolean;
  overall: number | null;
  scoresNote: string;
  series: Item[]; episodes: Item[]; caseStudies: Item[]; ventures: Item[]; agents: Item[]; skills: Item[]; merch: Item[];
  workflows: Workflows;
  api: { rest: string; nonce: string; python: string; analytics: boolean };
}

export type Quality = 'high' | 'medium' | 'low' | 'static';
