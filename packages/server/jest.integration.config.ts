import type { Config } from 'jest';
import { INTEGRATION_SUITES } from './jest.integration.list';

/**
 * Integrations-Suites gegen einen laufenden Stack (Server :4000, MongoDB, Redis, Neo4j).
 * Run: npm run test:integration --workspace=@thearchitect/server
 */
const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: INTEGRATION_SUITES.map((f) => `<rootDir>/src/__tests__/${f}`),
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testTimeout: 30_000,
};

export default config;
