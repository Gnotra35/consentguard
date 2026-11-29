import { useState } from 'react';
import { History, Trash2, Search, LogIn } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAppStore } from '../store.js';
import { EmptyState } from '../components/EmptyState.js';
import { Loading } from '../components/Loading.js';
import { Dialog } from '../components/Dialog.js';
import { useToast } from '../components/Toast.js';
import {
  listAnalyses,
  listRequests,
  deleteAnalysis,
  deleteAll,
} from '../../lib/db.js';
import { hasFirebaseConfig, signInWithGoogle } from '../../lib/firebase.js';
import type { AnalysisResult, RequestDraft } from '../../types/index.js';

type HistoryFilter = 'all' | 'analyses' | 'requests';

export function HistoryScreen() {
  const { user, setCurrentAnalysis, setCurrentDraft, setActiveTab } = useAppStore();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const { show: showToast, ToastComponent } = useToast();

  const {
    data: analyses = [],
    isLoading: loadingAnalyses,
    refetch: refetchAnalyses,
  } = useQuery({
    queryKey: ['analyses', user?.uid ?? 'local'],
    queryFn: listAnalyses,
  });

  const {
    data: requests = [],
    isLoading: loadingRequests,
    refetch: refetchRequests,
  } = useQuery({
    queryKey: ['requests', user?.uid ?? 'local'],
    queryFn: listRequests,
  });

  const isLoading = loadingAnalyses || loadingRequests;

  const filteredAnalyses =
    filter === 'requests'
      ? []
      : analyses.filter((a: AnalysisResult) =>
          a.domain.toLowerCase().includes(search.toLowerCase())
        );

  const filteredRequests =
    filter === 'analyses'
      ? []
      : requests.filter((r: RequestDraft) =>
          r.domain.toLowerCase().includes(search.toLowerCase())
        );

  const totalCount = filteredAnalyses.length + filteredRequests.length;

  const confirmDeleteOne = async () => {
    if (!deleteTargetId) return;
    await deleteAnalysis(deleteTargetId);
    setDeleteTargetId(null);
    refetchAnalyses();
    showToast('Deleted');
  };

  const confirmDeleteAll = async () => {
    await deleteAll();
    setDeleteAllOpen(false);
    refetchAnalyses();
    refetchRequests();
    showToast('All history deleted');
  };

  const handleOpenAnalysis = (item: AnalysisResult) => {
    setCurrentAnalysis(item);
    setActiveTab('summary');
  };

  const handleOpenRequest = (item: RequestDraft) => {
    setCurrentDraft(item);
    setActiveTab('request');
  };

  const handleSignIn = async () => {
    if (!hasFirebaseConfig()) {
      showToast('Configure Firebase in .env to enable cloud sync', 'info');
      return;
    }
    try {
      await signInWithGoogle();
      showToast('Signed in');
    } catch {
      showToast('Sign-in unavailable', 'error');
    }
  };

  const riskColor: Record<string, string> = {
    Low: 'bg-risk-low',
    Medium: 'bg-risk-med',
    High: 'bg-risk-high',
  };

  return (
    <div className="p-4 flex flex-col gap-4">
      {!user && (
        <div className="flex items-center justify-between gap-2 p-2.5 bg-surface border border-border rounded-card">
          <p className="text-caption text-muted">Sign in to sync history across devices.</p>
          <button
            onClick={handleSignIn}
            className="flex items-center gap-1 px-2.5 py-1 bg-accent-soft text-accent rounded-input text-caption font-medium flex-shrink-0 hover:bg-accent hover:text-white transition-colors"
          >
            <LogIn size={12} />
            Sign in
          </button>
        </div>
      )}

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by domain..."
          aria-label="Search history by domain"
          className="w-full pl-8 pr-3 py-2 border border-border rounded-input text-body text-text bg-surface focus:outline-none focus:border-accent"
        />
      </div>

      <div className="flex gap-2">
        {(['all', 'analyses', 'requests'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1 rounded-chip text-caption font-medium capitalize transition-colors ${
              filter === f
                ? 'bg-accent text-white'
                : 'bg-accent-soft text-accent hover:bg-accent hover:text-white'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {isLoading && <Loading text="Loading history..." />}

      {!isLoading && totalCount === 0 && (
        <EmptyState
          icon={<History size={48} />}
          title="Nothing saved yet"
          description="Analyze a policy to see it here."
        />
      )}

      {!isLoading && totalCount > 0 && (
        <>
          <div className="flex flex-col gap-2">
            {filteredAnalyses.map((item: AnalysisResult) => (
              <div
                key={`a-${item.id}`}
                className="flex items-center gap-3 p-3 bg-surface border border-border rounded-card"
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${riskColor[item.risk.level] ?? 'bg-muted'}`}
                  title={`${item.risk.level} risk`}
                />
                <button
                  type="button"
                  onClick={() => handleOpenAnalysis(item)}
                  className="flex-1 min-w-0 text-left"
                >
                  <p className="text-body font-medium text-text truncate">{item.domain}</p>
                  <p className="text-caption text-muted">
                    {new Date(item.createdAt).toLocaleDateString('en-IN')} · Risk{' '}
                    {item.risk.score}/100 ·{' '}
                    <span className={item.meta.path === 'on-device' ? 'text-ondevice' : 'text-cloud'}>
                      {item.meta.path === 'on-device' ? 'On-device' : 'Cloud'}
                    </span>
                  </p>
                </button>
                <button
                  onClick={() => setDeleteTargetId(item.id)}
                  aria-label={`Delete ${item.domain}`}
                  className="p-1.5 text-muted hover:text-risk-high transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}

            {filteredRequests.map((item: RequestDraft) => (
              <button
                key={`r-${item.id}`}
                type="button"
                onClick={() => handleOpenRequest(item)}
                className="flex items-center gap-3 p-3 bg-surface border border-border rounded-card text-left hover:border-accent transition-colors"
              >
                <span className="px-2 py-0.5 rounded-chip bg-accent-soft text-accent text-[11px] font-medium">
                  {item.type}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-body font-medium text-text truncate">{item.domain}</p>
                  <p className="text-caption text-muted">
                    {new Date(item.createdAt).toLocaleDateString('en-IN')} · Template
                  </p>
                </div>
              </button>
            ))}
          </div>

          <button
            onClick={() => setDeleteAllOpen(true)}
            className="w-full py-2 text-caption text-risk-high border border-risk-high rounded-input hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
          >
            Delete all history
          </button>
        </>
      )}

      <Dialog
        open={deleteTargetId !== null}
        title="Delete entry?"
        description="This saved analysis will be permanently removed."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteOne}
        onCancel={() => setDeleteTargetId(null)}
      />

      <Dialog
        open={deleteAllOpen}
        title="Delete all history?"
        description="All saved analyses and request templates will be deleted from this device and your account."
        confirmLabel="Delete all"
        danger
        onConfirm={confirmDeleteAll}
        onCancel={() => setDeleteAllOpen(false)}
      />

      {ToastComponent}
    </div>
  );
}
