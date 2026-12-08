import type { BridgeGroup } from '../api/types';
import type { DatasetKey } from '../config';

/** Everyday-friendly program names alongside their official agency acronyms. */
export const FRIENDLY_PROGRAM: Record<DatasetKey, string> = {
  dpwh: 'Public Works & Roads (DPWH)',
  fmr: 'Farm-to-Market Roads (FMR)',
  hfep: 'Health Facilities (HFEP)',
  nia: 'Irrigation Systems (NIA)',
};

/** Plain-English explanations for each 2027 comparison status. */
export const FRIENDLY_GROUP_HELP: Record<BridgeGroup, string> = {
  house_only: 'Listed in the House bill, not in the President’s proposal (candidate to check).',
  nep_only: 'Listed in the President’s proposal (NEP), not matched in the House bill yet.',
  unchanged: 'Same proposed peso amount in both budget versions.',
  increased: 'Higher peso amount in the House bill than in the President’s proposal.',
  decreased: 'Lower peso amount in the House bill than in the President’s proposal.',
  scope_review: 'Matched between versions, but wording or project scope changed — review carefully.',
};
