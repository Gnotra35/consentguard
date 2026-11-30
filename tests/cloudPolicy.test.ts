import { beforeEach, describe, expect, it, vi } from 'vitest';
import { analyzePolicy } from '../src/lib/analyze.js';
import { runTask } from '../src/lib/ai.js';
import { policyFullSchema } from '../src/lib/prompts.js';

vi.mock('../src/lib/ai.js', () => ({ runTask: vi.fn() }));
vi.mock('../src/lib/db.js', () => ({ saveAnalysis: vi.fn().mockResolvedValue(undefined) }));

const analyze = vi.mocked(runTask);
const longPolicy = 'We retain personal data for a year. '.repeat(500);

describe('long policy analysis', () => {
  beforeEach(() => {
    analyze.mockReset().mockResolvedValue({
      text: JSON.stringify({ summary: ['The policy retains personal data for a year.'] }),
      meta: { path: 'cloud', reason: 'user-setting', ms: 100 },
    });
  });

  it('sends the full policy in one request in cloud-only mode', async () => {
    const result = await analyzePolicy(longPolicy, 'https://example.com/privacy', {
      mode: 'cloud-only',
      cloudConsentGiven: true,
      bypassCache: true,
    });

    expect(analyze).toHaveBeenCalledTimes(1);
    expect(analyze).toHaveBeenCalledWith(
      'policy-extract',
      expect.stringContaining(longPolicy),
      expect.objectContaining({ mode: 'cloud-only', schema: policyFullSchema })
    );
    expect(result.truncated).toBe(false);
    expect(result.meta.path).toBe('cloud');
  });

  it('still chunks a policy that exceeds the on-device budget', async () => {
    analyze.mockResolvedValue({
      text: '{"summary":["On-device result"]}',
      meta: { path: 'on-device', reason: 'user-setting', ms: 50 },
    });
    await analyzePolicy(longPolicy, 'https://example.com/privacy', {
      mode: 'on-device-only',
      bypassCache: true,
    });

    expect(analyze.mock.calls.length).toBeGreaterThan(1);
    for (const [task, , options] of analyze.mock.calls) {
      expect(task).toBe('policy-extract');
      expect(options.mode).toBe('on-device-only');
    }
  });

  it('does not reuse a cloud result for an on-device run of the same page', async () => {
    const policy = 'We collect personal information to deliver the service.';
    const url = 'https://example.com/privacy-mode-cache-test';
    await analyzePolicy(policy, url, { mode: 'cloud-only', cloudConsentGiven: true });
    analyze.mockResolvedValueOnce({
      text: '{"summary":["On-device result"]}',
      meta: { path: 'on-device', reason: 'user-setting', ms: 50 },
    });

    const result = await analyzePolicy(policy, url, { mode: 'on-device-only' });
    expect(result.meta.path).toBe('on-device');
    expect(analyze).toHaveBeenCalledTimes(2);
  });

  it('keeps the fallback reason and tries local again on the next preferred run', async () => {
    analyze.mockResolvedValueOnce({
      text: '{"summary":["Cloud result"]}',
      meta: { path: 'cloud', reason: 'timeout-fallback', ms: 100 },
    });
    const opts = { mode: 'prefer-on-device', cloudConsentGiven: true } as const;
    const url = 'https://example.com/privacy-prefer-cache-test';
    const cloud = await analyzePolicy(longPolicy, url, opts);
    expect(cloud.meta).toMatchObject({ path: 'cloud', reason: 'timeout-fallback' });
    expect(analyze.mock.calls.slice(1).every(([, , options]) => options.mode === 'cloud-only')).toBe(true);

    analyze.mockClear().mockResolvedValue({
      text: '{"summary":["Local result"]}',
      meta: { path: 'on-device', reason: 'model-available', ms: 50 },
    });
    const local = await analyzePolicy(longPolicy, url, opts);
    expect(local.meta.path).toBe('on-device');
    expect(analyze.mock.calls.every(([, , options]) => options.mode === 'prefer-on-device')).toBe(true);
  });
});
