import { describe, test, expect } from 'vitest';
import { getPipelineStages } from './pipelineStages';

describe('getPipelineStages (THE-848)', () => {
  test('flag off equals today\'s tables', () => {
    const { stages, stageOrder, sectionToStageIdx } = getPipelineStages(false);
    expect(stages.map((s) => [s.id, s.label, s.section])).toEqual([
      ['uploaded', 'Upload', 'standards'],
      ['mapped', 'Map', 'matrix'],
      ['remediate', 'Remediate', 'remediate'],
      ['policies_generated', 'Gen. Policies', 'policies'],
      ['roadmap_ready', 'Roadmap', 'roadmap'],
      ['tracking', 'Track', 'progress'],
      ['audit_ready', 'Audit', 'audit'],
    ]);
    // F5: after a rollback a stored 'requirements_derived' sits on Upload (index 0).
    expect(stageOrder).toEqual({
      uploaded: 0, requirements_derived: 0, mapped: 1, remediate: 1, policies_generated: 3,
      roadmap_ready: 4, tracking: 5, audit_ready: 6,
    });
    expect(sectionToStageIdx).toEqual({
      standards: 0, pipeline: 0, matrix: 1, remediate: 2, policies: 3,
      roadmap: 4, elements: 4, progress: 5, audit: 6,
    });
  });

  test('flag on inserts Requirements at index 1 and shifts the rest', () => {
    const { stages, stageOrder, sectionToStageIdx } = getPipelineStages(true);
    expect(stages.map((s) => s.id)).toEqual([
      'uploaded', 'requirements_derived', 'mapped', 'remediate',
      'policies_generated', 'roadmap_ready', 'tracking', 'audit_ready',
    ]);
    expect(stages[1]).toMatchObject({ label: 'Requirements', section: 'requirements' });
    expect(stageOrder).toEqual({
      uploaded: 0, requirements_derived: 1, mapped: 2, remediate: 2,
      policies_generated: 4, roadmap_ready: 5, tracking: 6, audit_ready: 7,
    });
    expect(sectionToStageIdx).toEqual({
      standards: 0, pipeline: 0, requirements: 1, matrix: 2, remediate: 3,
      policies: 4, roadmap: 5, elements: 5, progress: 6, audit: 7,
    });
  });
});
