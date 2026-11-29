import type { Config } from 'jest';
import { INTEGRATION_SUITES } from './jest.integration.list';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/__tests__/**/*.test.ts'],
  // Live-Stack-Suites laufen separat: `npm run test:integration` (jest.integration.config.ts).
  testPathIgnorePatterns: ['/node_modules/', ...INTEGRATION_SUITES.map((f) => `/src/__tests__/${f.replace(/\./g, '\\.')}$`)],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testTimeout: 15_000,
};

export default config;
