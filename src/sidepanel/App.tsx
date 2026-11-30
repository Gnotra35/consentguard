import { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header.js';
import { TabBar } from './components/TabBar.js';
import { SummaryScreen } from './screens/SummaryScreen.js';
import { ShieldScreen } from './screens/ShieldScreen.js';
import { RequestScreen } from './screens/RequestScreen.js';
import { HistoryScreen } from './screens/HistoryScreen.js';
import { SettingsScreen } from './screens/SettingsScreen.js';
import { OnboardingFlow } from './components/OnboardingFlow.js';
import { useAppStore } from './store.js';
import { hasFirebaseConfig, initFirebase, subscribeAuth } from '../lib/firebase.js';
import { initRemoteConfig } from '../lib/remoteConfig.js';
import { checkAvailability } from '../lib/ai.js';
import type { Message } from '../types/index.js';

export type { TabId } from './store.js';

export default function App() {
  const [showSettings, setShowSettings] = useState(false);
  const mainPanel = useRef<HTMLElement>(null);
  const {
    activeTab,
    setActiveTab,
    onboardingDone,
    piiFindings,
    setModelAvailability,
    setUser,
    setIsOnline,
    setActiveField,
    syncStatsFromStorage,
  } = useAppStore();

  useEffect(() => {
    if (mainPanel.current) mainPanel.current.scrollTop = 0;
  }, [activeTab, onboardingDone]);

  useEffect(() => {
    // Workflow W4: Startup sequence (non-blocking)
    if (hasFirebaseConfig()) {
      initFirebase();
      initRemoteConfig().catch(() => { });
    }

    const unsubAuth = subscribeAuth((fbUser) => {
      if (fbUser) {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          isAnonymous: fbUser.isAnonymous,
        });
      } else {
        setUser(null);
      }
    });

    checkAvailability()
      .then((avail) => setModelAvailability(avail))
      .catch(() => setModelAvailability('unavailable'));

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // Keep live field updates & stats synced even while viewing other tabs
    const onRuntimeMessage = (msg: Message) => {
      if (msg.type === 'PII_FIELD_UPDATE') {
        setActiveField(msg.fieldId, msg.text, msg.fieldLabel);
      } else if (msg.type === 'SWITCH_TAB') {
        setActiveTab(msg.tab);
        setShowSettings(false);
      }
    };
    chrome.runtime.onMessage.addListener(onRuntimeMessage);

    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area !== 'local') return;
      if (changes.pendingTab?.newValue) {
        const next = changes.pendingTab.newValue;
        if (next === 'summary' || next === 'shield' || next === 'request' || next === 'history') {
          setActiveTab(next);
          setShowSettings(false);
          chrome.storage.local.remove(['pendingTab']);
        }
      }
      if (changes.statsOnDevice || changes.statsCloud || changes.statsPiiRedacted) {
        chrome.storage.local.get(
          ['statsOnDevice', 'statsCloud', 'statsPiiRedacted'],
          (res) => {
            syncStatsFromStorage({
              onDevice: (res.statsOnDevice as number | undefined) ?? 0,
              cloud: (res.statsCloud as number | undefined) ?? 0,
              piiRedacted: (res.statsPiiRedacted as number | undefined) ?? 0,
            });
          }
        );
      }
    };
    chrome.storage.onChanged.addListener(onStorageChange);

    return () => {
      unsubAuth();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      chrome.runtime.onMessage.removeListener(onRuntimeMessage);
      chrome.storage.onChanged.removeListener(onStorageChange);
    };
  }, [setActiveField, setActiveTab, setIsOnline, setModelAvailability, setUser, syncStatsFromStorage]);

  if (!onboardingDone) {
    return <OnboardingFlow />;
  }

  return (
    <>
      <div hidden={showSettings}>
        <div className="panel-frame">
          <Header onOpenSettings={() => setShowSettings(true)} />
          <main className="panel-main" ref={mainPanel}>
            <div hidden={activeTab !== 'summary'}>
              <SummaryScreen visible={!showSettings && activeTab === 'summary'} />
            </div>
            {activeTab === 'shield' && <ShieldScreen />}
            {activeTab === 'request' && <RequestScreen />}
            {activeTab === 'history' && (
              <HistoryScreen onOpenSettings={() => setShowSettings(true)} />
            )}
          </main>
          <TabBar active={activeTab} onChange={setActiveTab} shieldBadge={piiFindings.length} />
        </div>
      </div>
      {showSettings && (
        <div className="panel-frame">
          <SettingsScreen onBack={() => setShowSettings(false)} />
        </div>
      )}
    </>
  );
}
