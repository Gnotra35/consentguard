import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FirebaseError } from 'firebase/app';
import { InferenceMode, InferenceSource } from 'firebase/ai';
import { CloudConsentRequiredError, runTask } from '../src/lib/ai.js';
import { FirebaseAppCheckError } from '../src/lib/firebase.js';

const { generateContent, getGenerativeModel, verifyAppCheck } = vi.hoisted(() => {
  const generateContent = vi.fn();
  return {
    generateContent,
    getGenerativeModel: vi.fn((_ai: unknown, _options: unknown) => ({ generateContent })),
    verifyAppCheck: vi.fn(),
  };
});

vi.mock('firebase/ai', async (importOriginal) => ({
  ...await importOriginal<typeof import('firebase/ai')>(),
  getGenerativeModel,
}));

vi.mock('../src/lib/firebase.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/lib/firebase.js')>(),
  hasFirebaseConfig: () => true,
  getFirebaseAI: () => ({}),
  verifyFirebaseAppCheck: verifyAppCheck,
}));

describe('Firebase App Check on the cloud inference path', () => {
  const runCloudTask = () =>
    runTask('policy-extract', 'Sample policy text', {
      mode: 'cloud-only',
      cloudConsentGiven: true,
    });

  beforeEach(() => {
    generateContent.mockReset();
    getGenerativeModel.mockClear();
    verifyAppCheck.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('does not send the prompt if App Check rejects the token', async () => {
    verifyAppCheck.mockRejectedValue(
      new FirebaseAppCheckError(undefined, new FirebaseError(
        'appCheck/fetch-status-error',
        'Internal App Check exchange error',
        { httpStatus: 403 }
      ))
    );

    await expect(runCloudTask()).rejects.toThrow('token exchange failed (HTTP 403)');
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('gives registration instructions if AI Logic rejects a token after verification', async () => {
    generateContent.mockRejectedValue(
      new Error('[401 Unauthorized] Firebase App Check token is invalid.')
    );

    await expect(runCloudTask()).rejects.toBeInstanceOf(FirebaseAppCheckError);
    expect(verifyAppCheck).toHaveBeenCalledOnce();
  });

  it('returns the Firebase AI result after successful verification', async () => {
    generateContent.mockResolvedValue({
      response: { inferenceSource: InferenceSource.IN_CLOUD, text: () => 'Summary' },
    });

    await expect(runCloudTask()).resolves.toMatchObject({
      text: 'Summary',
      meta: { path: 'cloud' },
    });
    expect(getGenerativeModel).toHaveBeenCalledWith(expect.anything(), {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: 'gemini-3.5-flash-lite' },
    });
    expect(generateContent).toHaveBeenCalledWith('Sample policy text', {
      timeout: 45_000,
      signal: undefined,
    });
    expect(verifyAppCheck.mock.invocationCallOrder[0]).toBeLessThan(
      generateContent.mock.invocationCallOrder[0]
    );
  });

  it('tries the Firebase text-only model locally in prefer-on-device mode', async () => {
    const availability = vi.fn().mockResolvedValue('available');
    vi.stubGlobal('LanguageModel', { availability, create: vi.fn() });
    generateContent.mockResolvedValue({
      response: { inferenceSource: InferenceSource.ON_DEVICE, text: () => 'Local summary' },
    });

    await expect(runTask('policy-extract', 'Sample policy text', {
      mode: 'prefer-on-device',
      cloudConsentGiven: true,
    })).resolves.toMatchObject({ meta: { path: 'on-device' } });

    const textOptions = {
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    };
    expect(availability).toHaveBeenCalledWith(textOptions);
    expect(getGenerativeModel).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      mode: InferenceMode.ONLY_ON_DEVICE,
      onDeviceParams: { createOptions: expect.objectContaining(textOptions) },
    }));
    expect(verifyAppCheck).not.toHaveBeenCalled();
  });

  it('stays local when the Firebase adapter fails but the direct Chrome model works', async () => {
    const prompt = vi.fn().mockResolvedValue('Local summary');
    const destroy = vi.fn();
    vi.stubGlobal('LanguageModel', {
      availability: vi.fn().mockResolvedValue('available'),
      create: vi.fn().mockResolvedValue({ prompt, destroy }),
    });
    generateContent.mockRejectedValueOnce(new Error('Adapter error'));

    await expect(runTask('policy-extract', 'Sample policy text', {
      mode: 'prefer-on-device',
      cloudConsentGiven: true,
    })).resolves.toMatchObject({ meta: { path: 'on-device' } });

    expect(prompt).toHaveBeenCalledOnce();
    expect(destroy).toHaveBeenCalledOnce();
    expect(verifyAppCheck).not.toHaveBeenCalled();
  });

  it('uses cloud after a local failure when allowed and records the reason', async () => {
    vi.stubGlobal('LanguageModel', {
      availability: vi.fn().mockResolvedValue('available'),
      create: vi.fn().mockRejectedValue(new Error('Local inference failed')),
    });
    generateContent
      .mockRejectedValueOnce(new Error('Adapter error'))
      .mockResolvedValueOnce({
        response: { inferenceSource: InferenceSource.IN_CLOUD, text: () => 'Cloud summary' },
      });

    await expect(runTask('policy-extract', 'Sample policy text', {
      mode: 'prefer-on-device',
      cloudConsentGiven: true,
    })).resolves.toMatchObject({ meta: { path: 'cloud', reason: 'on-device-error' } });

    expect(getGenerativeModel.mock.calls.map(([, options]) => options)).toEqual([
      expect.objectContaining({ mode: InferenceMode.ONLY_ON_DEVICE }),
      expect.objectContaining({ mode: InferenceMode.ONLY_IN_CLOUD }),
    ]);
    expect(verifyAppCheck).toHaveBeenCalledOnce();
  });

  it.each(['auto', 'prefer-on-device'] as const)(
    'blocks a cloud request in %s mode before obtaining permission',
    async (mode) => {
      vi.stubGlobal('LanguageModel', { availability: vi.fn().mockResolvedValue('unavailable') });
      await expect(runTask('policy-extract', 'Sample policy text', { mode }))
        .rejects.toBeInstanceOf(CloudConsentRequiredError);
      expect(getGenerativeModel).not.toHaveBeenCalled();
      expect(verifyAppCheck).not.toHaveBeenCalled();
      expect(generateContent).not.toHaveBeenCalled();
    }
  );

  it('tries local even in auto mode and stops before fallback if cloud processing is disabled', async () => {
    vi.stubGlobal('LanguageModel', {
      availability: vi.fn().mockResolvedValue('available'),
      create: vi.fn().mockRejectedValue(new Error('Local inference failed')),
    });
    generateContent.mockRejectedValueOnce(new Error('Adapter error'));

    await expect(runTask('policy-extract', 'Sample policy text', { mode: 'auto' }))
      .rejects.toBeInstanceOf(CloudConsentRequiredError);
    expect(getGenerativeModel).toHaveBeenCalledOnce();
    expect(getGenerativeModel).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      mode: InferenceMode.ONLY_ON_DEVICE,
    }));
    expect(verifyAppCheck).not.toHaveBeenCalled();
  });
});
