import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SummaryScreen } from '../src/sidepanel/screens/SummaryScreen.js';
import { ShieldScreen } from '../src/sidepanel/screens/ShieldScreen.js';
import { RequestScreen } from '../src/sidepanel/screens/RequestScreen.js';
import { HistoryScreen } from '../src/sidepanel/screens/HistoryScreen.js';
import { SettingsScreen } from '../src/sidepanel/screens/SettingsScreen.js';
import { useAppStore } from '../src/sidepanel/store.js';

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('Screen state rendering', () => {
  beforeEach(() => {
    useAppStore.setState({
      onboardingDone: true,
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

  it('SummaryScreen renders empty state and paste mode', () => {
    render(<SummaryScreen />);
    expect(screen.getByText('Analyze a privacy policy')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze this page' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Paste text instead' }));
    expect(screen.getByLabelText('Paste policy text')).toBeInTheDocument();
  });

  it('SummaryScreen renders offline banner and loaded analysis with High risk red flags open', () => {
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
    expect(screen.getByText(/You are offline/i)).toBeInTheDocument();
    expect(screen.getByText(/Only the first portion was analyzed/i)).toBeInTheDocument();
    expect(screen.getByText('85')).toBeInTheDocument();
    expect(screen.getByText('Sells personal data')).toBeInTheDocument();
    expect(screen.getByText('On-device')).toBeInTheDocument();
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
    renderWithQuery(<HistoryScreen />);
    expect(screen.getByText(/Sign in to sync history across devices/i)).toBeInTheDocument();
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
});

