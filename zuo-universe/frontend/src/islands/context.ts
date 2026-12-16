import type { Quality, Universe } from '../lib/types';

export interface IslandContext { data: Universe; tier: Quality; el: HTMLElement }
export type IslandProps<P = Record<string, unknown>> = { ctx: IslandContext; props: P };
