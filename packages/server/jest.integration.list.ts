/**
 * Suites, die einen LAUFENDEN Server auf localhost:4000 samt MongoDB/Redis
 * (teils Neo4j) brauchen (siehe jeweiliger Dateikopf "Prerequisites").
 * Ohne Stack stürzt der Jest-Worker beim Serialisieren des Verbindungsfehlers
 * ab — deshalb laufen sie nicht in `npm test`, sondern in `npm run test:integration`.
 *
 * rbac.test.ts enthält zusätzlich reine Unit-Tests (Part 1); sie laufen hier mit.
 */
export const INTEGRATION_SUITES = [
  'advisor.test.ts',
  'audit.test.ts',
  'auth.test.ts',
  'mirofish-phase2.test.ts',
  'rbac.test.ts',
  'remediation.test.ts',
  'roadmap.test.ts',
];
