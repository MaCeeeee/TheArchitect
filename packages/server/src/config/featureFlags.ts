/**
 * Zentrale Feature-Flags (serverseitig). Werte werden bei jedem Aufruf aus
 * `process.env` gelesen, damit Tests und Laufzeit-Änderungen greifen.
 */

/** THE-847 / ADR-0008 Phase 2: Requirements-Stufe in der Compliance-Pipeline. */
export function isPipelineReqStageEnabled(): boolean {
  return process.env.PIPELINE_REQ_STAGE === 'true';
}
