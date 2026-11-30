import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/api', () => ({
  compliancePipelineAPI: { approvePolicies: vi.fn(), getStatus: vi.fn(), getPortfolio: vi.fn() },
  complianceMappingAPI: {},
  governanceAPI: {},
  architectureAPI: { getElements: vi.fn(), getConnections: vi.fn() },
  requirementsAPI: {},
  requirementStageAPI: {},
}));

import { useComplianceStore } from './complianceStore';
import { compliancePipelineAPI } from '../services/api';

const approve = vi.mocked(compliancePipelineAPI.approvePolicies);

describe('approvePolicies — rejected rules are passed through', () => {
  beforeEach(() => {
    approve.mockReset();
    useComplianceStore.getState().clear();
    useComplianceStore.setState({
      refreshStats: vi.fn().mockResolvedValue(undefined),
      loadPortfolio: vi.fn().mockResolvedValue(undefined),
    } as never);
  });

  test('returns created count and the rules the server dropped', async () => {
    const rejectedRules = [{ policyName: 'Draft A', index: 0, field: 'name', reason: 'invalid regex: missing closing )' }];
    approve.mockResolvedValue({ data: { created: 2, policies: [], rejectedRules } } as never);

    const result = await useComplianceStore.getState().approvePolicies('p1', 's1', []);
    expect(result).toEqual({ created: 2, rejectedRules });
  });

  test('older servers without rejectedRules yield an empty list', async () => {
    approve.mockResolvedValue({ data: { created: 1, policies: [] } } as never);
    const result = await useComplianceStore.getState().approvePolicies('p1', 's1', []);
    expect(result).toEqual({ created: 1, rejectedRules: [] });
  });

  test('a failed request yields nothing created', async () => {
    approve.mockRejectedValue(new Error('boom'));
    const result = await useComplianceStore.getState().approvePolicies('p1', 's1', []);
    expect(result).toEqual({ created: 0, rejectedRules: [] });
  });
});
