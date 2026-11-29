/**
 * lib/remoteConfig.ts
 * Fetches Remote Config values with in-code defaults.
 * Never blocks the UI on fetch.
 */

import {
  fetchAndActivate,
  getValue,
  type RemoteConfig,
} from 'firebase/remote-config';
import { getFirebaseRemoteConfig } from './firebase.js';
import { setRiskWeights } from './risk.js';

// In-code defaults
const DEFAULTS = {
  ON_DEVICE_MAX_TOKENS: 3000,
  ENABLE_CHUNKING: true,
  AI_TIMEOUT_MS: 20000,
  CLOUD_CALLS_PER_HOUR: 20,
  ENABLE_HINDI_OUTPUT: false,
  RISK_WEIGHTS_JSON: JSON.stringify({
    sellsData: 25,
    retentionUnspecified: 15,
    noDeletion: 20,
    sensitiveData: 15,
    crossBorder: 10,
    noGrievance: 15,
  }),
} as const;

let config: RemoteConfig | null = null;
let initialized = false;

/** Fetches Remote Config on startup. Never throws or blocks the UI. */
export async function initRemoteConfig(): Promise<void> {
  try {
    config = getFirebaseRemoteConfig();

    // Set defaults
    config.defaultConfig = {
      ON_DEVICE_MAX_TOKENS: DEFAULTS.ON_DEVICE_MAX_TOKENS,
      ENABLE_CHUNKING: DEFAULTS.ENABLE_CHUNKING,
      AI_TIMEOUT_MS: DEFAULTS.AI_TIMEOUT_MS,
      CLOUD_CALLS_PER_HOUR: DEFAULTS.CLOUD_CALLS_PER_HOUR,
      ENABLE_HINDI_OUTPUT: DEFAULTS.ENABLE_HINDI_OUTPUT,
      RISK_WEIGHTS_JSON: DEFAULTS.RISK_WEIGHTS_JSON,
    };

    // Short minimum fetch interval in dev
    config.settings = {
      minimumFetchIntervalMillis:
        import.meta.env.DEV ? 60_000 : 12 * 60 * 60 * 1000,
      fetchTimeoutMillis: 10_000,
    };

    await fetchAndActivate(config);
    initialized = true;

    // Apply risk weights from Remote Config
    const weightsJson = getStringValue('RISK_WEIGHTS_JSON');
    try {
      const weights = JSON.parse(weightsJson) as Record<string, number>;
      setRiskWeights(weights);
    } catch {
      // Keep defaults
    }
  } catch {
    // Remote Config unavailable – use in-code defaults silently
    initialized = true;
  }
}

function getStringValue(key: string): string {
  if (!config || !initialized) return String(DEFAULTS[key as keyof typeof DEFAULTS]);
  return getValue(config, key).asString() || String(DEFAULTS[key as keyof typeof DEFAULTS]);
}

function getNumberValue(key: string): number {
  if (!config || !initialized) return Number(DEFAULTS[key as keyof typeof DEFAULTS]);
  const v = getValue(config, key).asNumber();
  return v || Number(DEFAULTS[key as keyof typeof DEFAULTS]);
}

function getBooleanValue(key: string): boolean {
  if (!config || !initialized) return Boolean(DEFAULTS[key as keyof typeof DEFAULTS]);
  return getValue(config, key).asBoolean();
}

export const remoteConfig = {
  get onDeviceMaxTokens() { return getNumberValue('ON_DEVICE_MAX_TOKENS'); },
  get enableChunking() { return getBooleanValue('ENABLE_CHUNKING'); },
  get aiTimeoutMs() { return getNumberValue('AI_TIMEOUT_MS'); },
  get cloudCallsPerHour() { return getNumberValue('CLOUD_CALLS_PER_HOUR'); },
  get enableHindiOutput() { return getBooleanValue('ENABLE_HINDI_OUTPUT'); },
};

