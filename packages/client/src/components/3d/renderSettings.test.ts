import { describe, test, expect } from 'vitest';
import { DEFAULT_RENDER_SETTINGS, resolveRenderSettings } from './renderSettings';

describe('renderSettings (THE-830)', () => {
  test('without overrides the defaults apply', () => {
    expect(resolveRenderSettings()).toEqual(DEFAULT_RENDER_SETTINGS);
    expect(resolveRenderSettings({})).toEqual(DEFAULT_RENDER_SETTINGS);
  });

  test('an override replaces only its own field', () => {
    const s = resolveRenderSettings({ multisampling: 0 });
    expect(s.multisampling).toBe(0);
    expect(s.maxDpr).toBe(DEFAULT_RENDER_SETTINGS.maxDpr);
    expect(s.bloom).toBe(DEFAULT_RENDER_SETTINGS.bloom);
  });

  test('maxDpr is clamped to 1..3', () => {
    expect(resolveRenderSettings({ maxDpr: 0.2 }).maxDpr).toBe(1);
    expect(resolveRenderSettings({ maxDpr: 9 }).maxDpr).toBe(3);
    expect(resolveRenderSettings({ maxDpr: 1.5 }).maxDpr).toBe(1.5);
  });

  test('an invalid value falls back to the default', () => {
    expect(resolveRenderSettings({ maxDpr: Number.NaN }).maxDpr).toBe(DEFAULT_RENDER_SETTINGS.maxDpr);
    expect(resolveRenderSettings({ multisampling: 3 }).multisampling).toBe(DEFAULT_RENDER_SETTINGS.multisampling);
  });

  test('bloom can be switched off', () => {
    expect(resolveRenderSettings({ bloom: false }).bloom).toBe(false);
  });

  test('an undefined override does not erase the default', () => {
    expect(resolveRenderSettings({ maxDpr: undefined }).maxDpr).toBe(DEFAULT_RENDER_SETTINGS.maxDpr);
  });

  test('the defaults are the measured choice of THE-828', () => {
    expect(DEFAULT_RENDER_SETTINGS).toEqual({ maxDpr: 1.5, multisampling: 0, bloom: true });
  });
});
