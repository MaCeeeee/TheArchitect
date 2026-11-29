import { Upload, GitBranch, FileCheck, Map, TrendingUp, ClipboardCheck, Wrench, ListChecks } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface PipelineStageDef {
  id: string;
  label: string;
  icon: LucideIcon;
  section: string;
}

const BASE_STAGES: PipelineStageDef[] = [
  { id: 'uploaded', label: 'Upload', icon: Upload, section: 'standards' },
  { id: 'mapped', label: 'Map', icon: GitBranch, section: 'matrix' },
  { id: 'remediate', label: 'Remediate', icon: Wrench, section: 'remediate' },
  { id: 'policies_generated', label: 'Gen. Policies', icon: FileCheck, section: 'policies' },
  { id: 'roadmap_ready', label: 'Roadmap', icon: Map, section: 'roadmap' },
  { id: 'tracking', label: 'Track', icon: TrendingUp, section: 'progress' },
  { id: 'audit_ready', label: 'Audit', icon: ClipboardCheck, section: 'audit' },
];

const REQUIREMENTS_STAGE: PipelineStageDef = {
  id: 'requirements_derived',
  label: 'Requirements',
  icon: ListChecks,
  section: 'requirements',
};

// Flag off: exactly the pre-THE-848 tables (incl. the UI-only 'remediate' quirk).
const BASE_STAGE_ORDER: Record<string, number> = {
  uploaded: 0,
  mapped: 1,
  remediate: 1, // shares 'mapped' backend stage — UI-only gateway
  policies_generated: 3,
  roadmap_ready: 4,
  tracking: 5,
  audit_ready: 6,
};

const BASE_SECTION_TO_STAGE_IDX: Record<string, number> = {
  standards: 0, pipeline: 0,
  matrix: 1,
  remediate: 2,
  policies: 3,
  roadmap: 4, elements: 4,
  progress: 5,
  audit: 6,
};

function shiftFromOne(table: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v >= 1 ? v + 1 : v]));
}

export function getPipelineStages(reqStageEnabled: boolean): {
  stages: PipelineStageDef[];
  stageOrder: Record<string, number>;
  sectionToStageIdx: Record<string, number>;
} {
  if (!reqStageEnabled) {
    return {
      stages: BASE_STAGES,
      // A 'requirements_derived' state stored while the flag was on sits on Upload (rollback).
      stageOrder: { ...BASE_STAGE_ORDER, requirements_derived: 0 },
      sectionToStageIdx: { ...BASE_SECTION_TO_STAGE_IDX },
    };
  }
  return {
    stages: [BASE_STAGES[0], REQUIREMENTS_STAGE, ...BASE_STAGES.slice(1)],
    stageOrder: { ...shiftFromOne(BASE_STAGE_ORDER), requirements_derived: 1 },
    sectionToStageIdx: { ...shiftFromOne(BASE_SECTION_TO_STAGE_IDX), requirements: 1 },
  };
}
