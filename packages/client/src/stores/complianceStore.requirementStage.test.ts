import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/api', () => ({
  compliancePipelineAPI: {},
  complianceMappingAPI: {},
  governanceAPI: {},
  architectureAPI: {},
  requirementsAPI: {},
  requirementStageAPI: { availability: vi.fn() },
}));

import { useComplianceStore } from './complianceStore';
import { requirementStageAPI } from '../services/api';

const availability = vi.mocked(requirementStageAPI.availability);

describe('requirement stage flag (THE-848)', () => {
  beforeEach(() => {
    availability.mockReset();
    useComplianceStore.getState().clear();
  });

  test('defaults to false', () => {
    expect(useComplianceStore.getState().requirementStageEnabled).toBe(false);
  });

  test('loadRequirementStageAvailability sets true from API', async () => {
    availability.mockResolvedValue({ data: { success: true, data: { enabled: true } } } as never);
    await useComplianceStore.getState().loadRequirementStageAvailability('p1');
    expect(availability).toHaveBeenCalledWith('p1');
    expect(useComplianceStore.getState().requirementStageEnabled).toBe(true);
  });

  test('falls back to false on error', async () => {
    useComplianceStore.setState({ requirementStageEnabled: true });
    availability.mockRejectedValue(new Error('boom'));
    await useComplianceStore.getState().loadRequirementStageAvailability('p1');
    expect(useComplianceStore.getState().requirementStageEnabled).toBe(false);
  });

  test('clear resets to false', () => {
    useComplianceStore.setState({ requirementStageEnabled: true });
    useComplianceStore.getState().clear();
    expect(useComplianceStore.getState().requirementStageEnabled).toBe(false);
  });
});
