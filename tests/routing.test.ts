import { describe, it, expect } from 'vitest';
import { decideRoute } from '../src/lib/ai.js';
import type { InferenceMode } from '../src/types/index.js';

describe('decideRoute', () => {
  it('always routes pii-contextual to on-device regardless of mode or availability', () => {
    const modes: InferenceMode[] = ['auto', 'prefer-on-device', 'cloud-only', 'on-device-only'];
    modes.forEach((mode) => {
      const decision = decideRoute(mode, 'pii-contextual', 100, 'unavailable', false);
      expect(decision.path).toBe('on-device');
      expect(decision.reason).toBe('local-only-task');
    });
  });

  it('routes cloud-only mode to cloud', () => {
    const decision = decideRoute('cloud-only', 'policy-extract', 100, 'available', true);
    expect(decision.path).toBe('cloud');
    expect(decision.reason).toBe('user-setting');
  });

  it('routes on-device-only mode to on-device', () => {
    const decision = decideRoute('on-device-only', 'policy-extract', 100, 'unavailable', true);
    expect(decision.path).toBe('on-device');
    expect(decision.reason).toBe('user-setting');
  });

  it('routes to on-device with offline reason when offline', () => {
    const decision = decideRoute('auto', 'policy-extract', 500, 'available', false);
    expect(decision.path).toBe('on-device');
    expect(decision.reason).toBe('offline');
  });

  it('routes to cloud when model unavailable online', () => {
    const decision = decideRoute('auto', 'policy-extract', 100, 'unavailable', true);
    expect(decision.path).toBe('cloud');
    expect(decision.reason).toBe('model-unavailable');
  });

  it('routes to cloud when input exceeds token threshold', () => {
    const decision = decideRoute('auto', 'policy-extract', 3500, 'available', true, 3000);
    expect(decision.path).toBe('cloud');
    expect(decision.reason).toBe('input-too-long');
  });

  it('respects dynamic Remote Config token threshold override', () => {
    const decision = decideRoute('auto', 'policy-extract', 3500, 'available', true, 5000);
    expect(decision.path).toBe('on-device');
    expect(decision.reason).toBe('model-available');
  });

  it('prefer-on-device routes to cloud when unavailable', () => {
    const decision = decideRoute('prefer-on-device', 'request-draft', 100, 'downloadable', true);
    expect(decision.path).toBe('cloud');
    expect(decision.reason).toBe('model-unavailable');
  });

  it('lets Gemini Nano try a prompt above the estimate in prefer-on-device mode', () => {
    const decision = decideRoute('prefer-on-device', 'policy-extract', 3500, 'available', true, 3000);
    expect(decision).toEqual({ path: 'on-device', reason: 'model-available' });
  });
});
