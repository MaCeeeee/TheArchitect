/**
 * Requirements-Stufe der Compliance-Pipeline (THE-847, ADR-0008 Phase 2).
 * Gemeinsame Typen für Server und Client.
 */

export type SectionDerivationStatus =
  | 'preview_open'
  | 'confirmed'
  | 'no_obligation_confirmed'
  | 'all_rejected';

export interface ChainStatsView {
  clauses: number;
  unreadableExtractions: number;
  splitCount: number;
  clausesWithoutRequirement: number;
  implFreedomViolations: number;
  unreadableSysReqs: number;
}

export interface ClauseOutcome {
  contentId: string;
  path?: string;
  outcome: 'requirements' | 'no_requirement' | 'unreadable';
}

export interface StageSectionView {
  eId: string;
  number: string;
  title: string;
  clauseCount: number;
  derivation: {
    status: SectionDerivationStatus;
    stats: ChainStatsView;
    clauseOutcomes: ClauseOutcome[];
    requirementCount: number;
    derivedAt: string;
    confirmedAt?: string;
  } | null;
}

export interface RequirementStageSummary {
  activeRequirements: number;
  covered: number;
  enforced: number;
  open: number;
  clausesWithoutObligation: number;
  sectionsNotDerived: number;
  sectionsTotal: number;
}

export interface RequirementStageAvailability {
  enabled: boolean;
}
