import { useEffect, useState, type ChangeEvent } from 'react';
import { History, Trash2, Search, LogIn, Download } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '../store.js';
import { EmptyState } from '../components/EmptyState.js';
import { Loading } from '../components/Loading.js';
import { Dialog } from '../components/Dialog.js';
import { useToast } from '../components/Toast.js';
import { inferenceReason } from '../copy.js';
import {
  listAnalyses,
  listRequests,
  deleteAnalysis,
  deleteAll,
  HISTORY_STORAGE_KEYS,
  importLocalHistory,
} from '../../lib/db.js';
import { exportHistoryFile, parseHistoryFile } from '../../lib/historyTransfer.js';
import { hasGoogleOAuthConfig } from '../../lib/firebase.js';
import type { AnalysisResult, RequestDraft } from '../../types/index.js';

type HistoryFilter = 'all' | 'analyses' | 'requests';

const formatHistoryTime = (timestamp: number) => new Date(timestamp).toLocaleString('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function HistoryScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { user, setCurrentAnalysis, setCurrentDraft, setActiveTab } = useAppStore();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const { show: showToast, ToastComponent } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    const onStorageChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      if (changes[HISTORY_STORAGE_KEYS[0]]) void queryClient.invalidateQueries({ queryKey: ['analyses'] });
      if (changes[HISTORY_STORAGE_KEYS[1]]) void queryClient.invalidateQueries({ queryKey: ['requests'] });
    };
    chrome.storage.onChanged.addListener(onStorageChange);
    return () => chrome.storage.onChanged.removeListener(onStorageChange);
  }, [queryClient]);

  const {
    data: analyses = [],
    isLoading: loadingAnalyses,
    refetch: refetchAnalyses,
  } = useQuery({
    queryKey: ['analyses', user?.uid ?? 'local'],
    queryFn: listAnalyses,
    staleTime: 0,
  });

  const {
    data: requests = [],
    isLoading: loadingRequests,
    refetch: refetchRequests,
  } = useQuery({
    queryKey: ['requests', user?.uid ?? 'local'],
    queryFn: listRequests,
    staleTime: 0,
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
  const entries = [...filteredAnalyses, ...filteredRequests].sort((a, b) => b.createdAt - a.createdAt);

  const confirmDeleteOne = async () => {
    if (!deleteTargetId) return;
    try {
      await deleteAnalysis(deleteTargetId);
      void refetchAnalyses();
      showToast('Deleted');
    } catch {
      showToast('Could not delete the analysis. Try again.', 'error');
    } finally {
      setDeleteTargetId(null);
    }
  };

  const confirmDeleteAll = async () => {
    try {
      await deleteAll();
      void refetchAnalyses();
      void refetchRequests();
      showToast('All history deleted');
    } catch {
      showToast('Could not delete all history. Try again.', 'error');
    } finally {
      setDeleteAllOpen(false);
    }
  };

  const handleOpenAnalysis = (item: AnalysisResult) => {
    setCurrentAnalysis(item);
    setActiveTab('summary');
  };

  const handleOpenRequest = (item: RequestDraft) => {
    setCurrentDraft(item);
    setActiveTab('request');
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const imported = parseHistoryFile(await file.text());
      await importLocalHistory(imported.analyses, imported.requests);
      void refetchAnalyses();
      void refetchRequests();
      showToast('History imported');
    } catch {
      showToast('Could not import history. Choose a file exported by ConsentGuard.', 'error');
    }
  };

  const riskColor: Record<string, string> = {
    Low: 'bg-risk-low',
    Medium: 'bg-risk-med',
    High: 'bg-risk-high',
  };

  return (
    <div className="panel-screen history-screen">
      <div className="panel-heading">
        <div className="panel-heading__icon" aria-hidden="true"><History size={19} /></div>
        <h1 className="panel-title">History</h1>
      </div>
      {!user && (
        <div className="panel-card history-account flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
          <p className="text-caption text-muted">
            {hasGoogleOAuthConfig()
              ? 'Sign in to sync history across devices.'
              : 'History is saved on this device. Google sign-in needs setup.'}
          </p>
          <button
            onClick={onOpenSettings}
            className="flex items-center gap-1 px-2.5 py-1 bg-accent-soft text-accent rounded-input text-caption font-medium flex-shrink-0 hover:bg-accent hover:text-white transition-colors"
          >
            <LogIn size={12} />
            Account settings
          </button>
        </div>
      )}

      <div className="history-tools flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => exportHistoryFile({ analyses, requests })}
          disabled={isLoading || analyses.length + requests.length === 0}
          className="panel-tool-button disabled:opacity-50"
        >
          <Download size={14} /> Export history
        </button>
        <label className="panel-tool-button cursor-pointer focus-within:outline">
          <Download size={14} className="rotate-180" /> Import history
          <input type="file" accept=".json,application/json" className="sr-only" onChange={handleImport} />
        </label>
      </div>

      <div className="history-search relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search history"
          aria-label="Search history by domain"
          className="w-full pl-8 pr-3 py-2 border border-border rounded-input text-body text-text bg-surface focus:outline-none focus:border-accent"
        />
      </div>

      <div className="history-filters flex gap-2">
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
          <div className="history-entries flex flex-col gap-2">
            {entries.map((item) => 'risk' in item ? (
              <div
                key={`a-${item.id}`}
                className="panel-card flex items-center gap-3 p-3"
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
                  <p className="text-body font-medium text-text truncate" title={item.url}>{item.domain}</p>
                  <p className="text-caption text-muted">
                    {formatHistoryTime(item.createdAt)} · Risk{' '}
                    {item.risk.score}/100 ·{' '}
                    <span className={item.meta.path === 'on-device' ? 'text-ondevice' : 'text-cloud'}>
                      {item.meta.path === 'on-device' ? 'On-device' : 'Cloud'}
                    </span>
                    {item.meta.path === 'cloud' && item.meta.reason && ` · ${inferenceReason(item.meta)}`}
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
            ) : (
              <button
                key={`r-${item.id}`}
                type="button"
                onClick={() => handleOpenRequest(item)}
                className="panel-card flex items-center gap-3 p-3 text-left hover:border-accent transition-colors"
              >
                <span className="px-2 py-0.5 rounded-chip bg-accent-soft text-accent text-[11px] font-medium">
                  {item.type}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-body font-medium text-text truncate">{item.domain}</p>
                  <p className="text-caption text-muted">
                    {formatHistoryTime(item.createdAt)} · Template ·{' '}
                    {item.meta.path === 'on-device' ? 'On-device' : 'Cloud'}
                  </p>
                </div>
              </button>
            ))}
          </div>

          <button
            onClick={() => setDeleteAllOpen(true)}
            className="history-delete-all w-full py-2 text-caption text-risk-high border border-risk-high rounded-input hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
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
