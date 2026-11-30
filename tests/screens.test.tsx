import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FirebaseError } from 'firebase/app';
import { SummaryScreen } from '../src/sidepanel/screens/SummaryScreen.js';
import { ShieldScreen } from '../src/sidepanel/screens/ShieldScreen.js';
import { RequestScreen } from '../src/sidepanel/screens/RequestScreen.js';
import { HistoryScreen } from '../src/sidepanel/screens/HistoryScreen.js';
import { SettingsScreen } from '../src/sidepanel/screens/SettingsScreen.js';
import { useAppStore } from '../src/sidepanel/store.js';
import App from '../src/sidepanel/App.js';
import * as firebase from '../src/lib/firebase.js';
import * as analysis from '../src/lib/analyze.js';
import * as messaging from '../src/lib/messaging.js';
import type { AnalysisResult } from '../src/types/index.js';

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('Screen state rendering', () => {
  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    useAppStore.setState({
      onboardingDone: true,
      activeTab: 'summary',
      user: null,
      isOnline: true,
      currentAnalysis: null,
      currentDraft: null,
      activeFieldId: null,
      activeFieldText: '',
      activeFieldLabel: 'Form field',
      piiFindings: [],
      modelAvailability: 'unavailable',
      settings: { inferenceMode: 'auto', cloudConsentGiven: false },
      statsOnDevice: 3,
      statsCloud: 1,
      statsPiiRedacted: 5,
    });
  });

  it('SummaryScreen renders empty state and paste mode', async () => {
    render(<SummaryScreen />);
    expect(screen.getByText('Analyze a privacy policy')).toBeInTheDocument();
    await screen.findByText('Open a web page first, then press Analyze.');
    expect(screen.getByRole('button', { name: 'Analyze this page' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Paste text instead' }));
    expect(screen.getByLabelText('Paste policy text')).toBeInTheDocument();
  });

  it('keeps an in-progress cloud analysis when Settings are changed and closed', async () => {
    const url = 'https://example.com/privacy';
    vi.spyOn(firebase, 'hasFirebaseConfig').mockReturnValue(false);
    vi.spyOn(firebase, 'subscribeAuth').mockReturnValue(() => {});
    vi.spyOn(messaging, 'getActiveTab').mockResolvedValue({ url, title: 'Privacy policy', tabId: 1 });
    vi.spyOn(messaging, 'getPageText').mockResolvedValue({
      url,
      title: 'Privacy policy',
      text: 'We collect personal data as described in this privacy policy. '.repeat(60),
      truncated: false,
    });
    useAppStore.setState({ settings: { inferenceMode: 'cloud-only', cloudConsentGiven: true } });

    let completeAnalysis!: (result: AnalysisResult) => void;
    const pending = new Promise<AnalysisResult>((resolve) => { completeAnalysis = resolve; });
    const analyzePolicy = vi.spyOn(analysis, 'analyzePolicy').mockReturnValue(pending);
    renderWithQuery(<App />);
    await screen.findByText(url);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze this page' }));
    expect(await screen.findByText('Analyzing in the cloud')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    fireEvent.click(screen.getByLabelText(/On-device only/i));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Analyzing in the cloud')).toBeVisible();
    expect(analyzePolicy).toHaveBeenCalledTimes(1);

    await act(async () => completeAnalysis({
      id: 'settings-test',
      url,
      domain: 'example.com',
      createdAt: Date.now(),
      facts: {
        summary: ['Your analysis completed.'],
        dataCollected: [],
        sharedWith: [],
        retention: 'unspecified',
        userRights: [],
        deletionPossible: null,
        sellsData: null,
        sensitiveData: null,
        crossBorder: null,
        grievanceContact: null,
        redFlags: [],
      },
      risk: { level: 'Low', score: 0, signals: [] },
      meta: { path: 'cloud', reason: 'user-setting', ms: 500 },
    }));
    expect(screen.getByText('Your analysis completed.')).toBeVisible();
  });

  it('SummaryScreen renders offline banner and loaded analysis with High risk red flags open', async () => {
    useAppStore.setState({
      isOnline: false,
      currentAnalysis: {
        id: '1',
        url: 'https://example.com/privacy',
        domain: 'example.com',
        createdAt: Date.now(),
        facts: {
          summary: ['Shares data with ad networks'],
          dataCollected: ['Email', 'Phone'],
          sharedWith: ['Ad Partners'],
          retention: 'Indefinite',
          userRights: ['Access'],
          deletionPossible: false,
          sellsData: true,
          sensitiveData: false,
          crossBorder: true,
          grievanceContact: null,
          redFlags: ['Sells personal data'],
        },
        risk: {
          score: 85,
          level: 'High',
          signals: [{ label: 'Sells data', points: 25 }],
        },
        meta: { path: 'on-device', reason: 'model-available', ms: 150 },
        truncated: true,
      },
    });

    render(<SummaryScreen />);
    await screen.findByText('Open a web page first, then press Analyze.');
    expect(screen.getByText(/You are offline/i)).toBeInTheDocument();
    expect(screen.getByText(/Only the first portion was analyzed/i)).toBeInTheDocument();
    expect(screen.getByText('85')).toBeInTheDocument();
    expect(screen.getByText('Sells personal data')).toBeInTheDocument();
    expect(screen.getByText('On-device')).toBeInTheDocument();
  });

  it('refreshes the active page after a tab switch or navigation and skips restricted pages', async () => {
    const initialUrl = 'http://localhost:3000/policy-long';
    const nextUrl = 'https://example.org/privacy';
    const sendMessage = vi.spyOn(chrome.runtime, 'sendMessage')
      .mockImplementationOnce(async () => ({ ok: true, data: { tabId: 1, url: initialUrl } }))
      .mockImplementationOnce(async () => ({ ok: true, data: { tabId: 2, url: nextUrl } }))
      .mockImplementation(async () => ({ ok: false, error: 'Open a web page first, then press Analyze.' }));
    const extract = vi.spyOn(chrome.tabs, 'sendMessage').mockImplementation(async () => ({
      ok: true,
      data: { url: nextUrl, text: 'Demo text.', truncated: false },
    }));
    const activated = vi.spyOn(chrome.tabs.onActivated, 'addListener');
    const updated = vi.spyOn(chrome.tabs.onUpdated, 'addListener');
    const removeActivated = vi.spyOn(chrome.tabs.onActivated, 'removeListener');
    const removeUpdated = vi.spyOn(chrome.tabs.onUpdated, 'removeListener');

    const { unmount } = render(<SummaryScreen />);
    const [[onActivated]] = activated.mock.calls;
    const [[onUpdated]] = updated.mock.calls;
    expect(await screen.findByText(initialUrl)).toBeInTheDocument();

    await act(async () => onActivated({ tabId: 2, windowId: 1 }));
    expect(screen.getByText('example.org')).toBeInTheDocument();
    expect(screen.getByText(nextUrl)).toBeInTheDocument();
    expect(screen.queryByText(initialUrl)).not.toBeInTheDocument();

    const restrictedUrl = 'chrome://settings/';
    const tab = { active: true, url: restrictedUrl } as chrome.tabs.Tab;
    await act(async () => onUpdated(2, { url: restrictedUrl }, tab));
    expect(screen.queryByText(nextUrl)).not.toBeInTheDocument();
    expect(screen.getByText('Open a web page first, then press Analyze.')).toBeInTheDocument();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Analyze this page' })));
    expect(sendMessage).toHaveBeenCalledTimes(4);
    expect(extract).not.toHaveBeenCalled();
    expect(screen.getByText('Open a web page first, then press Analyze.')).toBeInTheDocument();

    sendMessage.mockImplementation(async () => ({ ok: true, data: { tabId: 2, url: nextUrl } }));
    await act(async () => onUpdated(2, { url: nextUrl }, { ...tab, url: nextUrl }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Analyze this page' })));
    expect(extract).toHaveBeenCalledWith(2, { type: 'GET_PAGE_TEXT' });
    expect(screen.getByText('This does not look like a privacy policy.')).toBeInTheDocument();

    unmount();
    expect(removeActivated).toHaveBeenCalledWith(onActivated);
    expect(removeUpdated).toHaveBeenCalledWith(onUpdated);
  });

  it('ShieldScreen renders no-field state, regex-only notice, and live findings', () => {
    const { rerender } = render(<ShieldScreen />);
    expect(screen.getByText('No field focused')).toBeInTheDocument();
    expect(screen.getByText(/Pattern checks still work/i)).toBeInTheDocument();
    expect(screen.getByText(/This text never leaves your device/i)).toBeInTheDocument();

    useAppStore.setState({
      activeFieldId: 'phone-input',
      activeFieldLabel: 'Phone Number',
      activeFieldText: 'Call +91 98765 43210 or mail test@example.com',
    });

    rerender(<ShieldScreen />);
    expect(screen.getByText('2 sensitive items found')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Redact all' })).toBeInTheDocument();
  });

  it('RequestScreen renders request types, form, and non-legal-advice disclaimer', () => {
    render(<RequestScreen />);
    expect(screen.getByRole('radio', { name: 'Erase' })).toBeInTheDocument();
    expect(screen.getByLabelText('Company')).toBeInTheDocument();
    expect(screen.getByLabelText(/Your name/i)).toBeInTheDocument();
    expect(screen.getByText(/Informational only\. This is not legal advice/i)).toBeInTheDocument();
  });

  it('HistoryScreen renders signed-out prompt and empty state', async () => {
    vi.spyOn(firebase, 'hasGoogleOAuthConfig').mockReturnValue(false);
    const openSettings = vi.fn();
    renderWithQuery(<HistoryScreen onOpenSettings={openSettings} />);
    expect(screen.getByText(/History is saved on this device/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Account settings' }));
    expect(openSettings).toHaveBeenCalledOnce();
    expect(await screen.findByText('Nothing saved yet')).toBeInTheDocument();
  });

  it('SettingsScreen renders inference modes, stats, and legal disclaimer', () => {
    render(<SettingsScreen onBack={() => {}} />);
    expect(screen.getByText('Auto (recommended)')).toBeInTheDocument();
    expect(screen.getByText('On-device only')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('5 PII items redacted')).toBeInTheDocument();
    expect(screen.getByText(/does not provide legal advice/i)).toBeInTheDocument();
  });

  it('shows the missing Google setup and explains when Firebase blocks anonymous sign-in', async () => {
    vi.spyOn(firebase, 'hasFirebaseConfig').mockReturnValue(true);
    vi.spyOn(firebase, 'hasGoogleOAuthConfig').mockReturnValue(false);
    vi.spyOn(firebase, 'signInAnonymouslyFallback').mockRejectedValue(
      new FirebaseError('auth/operation-not-allowed', 'Provider is disabled.')
    );

    render(<SettingsScreen onBack={() => {}} />);
    expect(screen.getByText(/Google sign-in needs a Chrome Extension OAuth client ID/i)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Sign in with Google' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start an anonymous Firebase session' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enable Anonymous in Firebase Console');
  });
});

