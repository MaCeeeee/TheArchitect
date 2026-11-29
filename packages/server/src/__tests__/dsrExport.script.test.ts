/**
 * THE-857 — dsr:export verweigert unvollständige Aufrufe und überschreibt nie.
 * Run: cd packages/server && npx jest dsrExport.script
 */
import { dsrExportProblem } from '../scripts/dsr-export';

const none = () => false;

describe('dsr:export Aufrufprüfung', () => {
  it('verlangt --email und --out', () => {
    expect(dsrExportProblem(undefined, 'x.json', none)).toMatch(/Usage/);
    expect(dsrExportProblem('kein-at', 'x.json', none)).toMatch(/Usage/);
    expect(dsrExportProblem('a@b.test', undefined, none)).toMatch(/Usage/);
    expect(dsrExportProblem('a@b.test', 'x.json', none)).toBeNull();
  });
  it('überschreibt keine vorhandene Datei', () => {
    expect(dsrExportProblem('a@b.test', 'x.json', () => true)).toMatch(/existiert bereits/);
  });
});
