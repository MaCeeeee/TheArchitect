import { describe, test, expect } from 'vitest';
import { filenameFrom } from './download';

describe('filenameFrom (THE-857)', () => {
  test('takes the server-provided filename', () => {
    expect(filenameFrom('attachment; filename="thearchitect-data-export-2026-11-29.json"')).toBe(
      'thearchitect-data-export-2026-11-29.json',
    );
  });
  test('falls back to a dated name when the header is missing', () => {
    expect(filenameFrom(undefined)).toMatch(/^thearchitect-data-export-\d{4}-\d{2}-\d{2}\.json$/);
  });
});
