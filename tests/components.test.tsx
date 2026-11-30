import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HybridBadge } from '../src/sidepanel/components/HybridBadge.js';
import { RiskMeter } from '../src/sidepanel/components/RiskMeter.js';
import { PiiList } from '../src/sidepanel/components/PiiList.js';
import { EmptyState } from '../src/sidepanel/components/EmptyState.js';
import { ErrorState } from '../src/sidepanel/components/ErrorState.js';
import { FactAccordion } from '../src/sidepanel/components/FactAccordion.js';

describe('HybridBadge', () => {
  it('renders On-device badge and local privacy notice', () => {
    render(<HybridBadge meta={{ path: 'on-device', reason: 'model-available', ms: 120 }} />);
    expect(screen.getByText('On-device')).toBeInTheDocument();
    expect(screen.getByText('The analysis ran in your browser.')).toBeInTheDocument();
    expect(screen.getByText('120ms')).toBeInTheDocument();
  });

  it('renders Cloud badge and cloud reason', () => {
    render(<HybridBadge meta={{ path: 'cloud', reason: 'input-too-long', ms: 840 }} />);
    expect(screen.getByText('Cloud')).toBeInTheDocument();
    expect(screen.getByText(/input too long for on-device/i)).toBeInTheDocument();
    expect(screen.getByText('Google Gemini processed text for this task through Firebase.')).toBeInTheDocument();
  });
});

describe('RiskMeter', () => {
  it('renders score, level, and accessible meter attributes', () => {
    render(<RiskMeter result={{ score: 72, level: 'High', signals: [] }} />);
    const meter = screen.getByRole('meter');
    expect(meter).toHaveAttribute('aria-valuenow', '72');
    expect(screen.getByText('72')).toBeInTheDocument();
    expect(screen.getByText('HIGH')).toBeInTheDocument();
  });

  it('renders Low risk level', () => {
    render(<RiskMeter result={{ score: 15, level: 'Low', signals: [] }} />);
    expect(screen.getByText('LOW')).toBeInTheDocument();
  });
});

describe('PiiList', () => {
  const sampleFindings = [
    {
      type: 'phone-in' as const,
      value: '9876543210',
      masked: '****3210',
      start: 0,
      end: 10,
      source: 'regex' as const,
    },
    {
      type: 'email' as const,
      value: 'user@example.com',
      masked: 'u****@example.com',
      start: 12,
      end: 28,
      source: 'regex' as const,
    },
  ];

  it('renders findings and fires redact callbacks', () => {
    const onRedact = vi.fn();
    const onRedactAll = vi.fn();
    render(
      <PiiList
        findings={sampleFindings}
        redacted={new Set([1])}
        onRedact={onRedact}
        onRedactAll={onRedactAll}
      />
    );
    expect(screen.getByText('2 sensitive items found')).toBeInTheDocument();
    expect(screen.getByText('****3210')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Redact Phone' }));
    expect(onRedact).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByRole('button', { name: 'Redact all' }));
    expect(onRedactAll).toHaveBeenCalled();

    expect(screen.getByRole('button', { name: 'Already redacted' })).toBeDisabled();
  });
});

describe('State & Accordion components', () => {
  it('renders EmptyState with title and action', () => {
    render(
      <EmptyState
        title="Nothing saved yet"
        description="Analyze a policy"
        action={<button>Go</button>}
      />
    );
    expect(screen.getByText('Nothing saved yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument();
  });

  it('renders ErrorState and triggers retry', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<ErrorState error="Network timeout" onRetry={onRetry} />);
    expect(screen.getByText('Network timeout')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalled();

    rerender(<ErrorState error={new Error('')} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('The operation failed without an error message.');
  });

  it('opens FactAccordion when defaultOpen is true', () => {
    render(<FactAccordion title="Red flags" items={['Sells data']} defaultOpen highlight />);
    expect(screen.getByText('Sells data')).toBeInTheDocument();
  });
});

