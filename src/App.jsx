import { useEffect, useState } from 'react';
import ToastNotifier from './components/cockpit/ToastNotifier';
import TodayView from './views/mvp/TodayView';
import JobsView from './views/mvp/JobsView';
import ApplicationsView from './views/mvp/ApplicationsView';
import OutreachView from './views/mvp/OutreachView';
import PreparationView from './views/mvp/PreparationView';
import OpportunitiesView from './views/mvp/OpportunitiesView';
import SettingsView from './views/mvp/SettingsView';
import jobsFeed from '../data/jobs.feed.json';
import sourceHealth from '../data/source-health.json';
import failedFetches from '../data/failed-fetches.json';
import {
  loadState2027,
  mergeFeedDatasetIntoState,
  reevaluateAllGate2Jobs,
  saveState2027,
  shouldShowWelcomeBack
} from './utils/storage';

const MVP_VIEWS = [
  { id: 'today', label: 'Today' },
  { id: 'jobs', label: 'Jobs' },
  { id: 'applications', label: 'Applications' },
  { id: 'outreach', label: 'Outreach' },
  { id: 'preparation', label: 'Preparation' },
  { id: 'opportunities', label: 'Opportunities' },
  { id: 'settings', label: 'Settings' }
];

export default function App() {
  const [view, setView] = useState('today');

  // Evaluate welcome-back (>48h) against stored lastVisitedAt before updating timestamp
  const [initialBundle] = useState(() => {
    let loaded = loadState2027();
    const welcomeBack = shouldShowWelcomeBack(loaded.meta?.lastVisitedAt);
    const feedStamp = jobsFeed?.lastSuccessfulRefresh || '';
    const loadedStamp = loaded.meta?.lastLoadedFeedAt || '';
    if (feedStamp && (!loadedStamp || loadedStamp < feedStamp)) {
      loaded = mergeFeedDatasetIntoState(loaded, jobsFeed);
    }
    const updated = {
      ...loaded,
      meta: {
        ...loaded.meta,
        lastVisitedAt: new Date().toISOString()
      }
    };
    return { state: updated, welcomeBack };
  });

  const [state, setState] = useState(initialBundle.state);
  const [showWelcomeBack, setShowWelcomeBack] = useState(initialBundle.welcomeBack);
  const [storageError, setStorageError] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const res = saveState2027(state);
    if (!res.ok) {
      setStorageError(res.error);
    } else {
      setStorageError(null);
    }
  }, [state]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const addToast = (message, tone = 'info') => {
    const color =
      tone === 'success'
        ? 'var(--green)'
        : tone === 'warning'
          ? 'var(--amber)'
          : 'var(--electric)';
    setToast({ message, color });
  };

  const mutateState = (fn) => {
    setState((prev) => {
      const clone = JSON.parse(JSON.stringify(prev));
      fn(clone);
      return clone;
    });
  };

  const downloadTextFile = (filename, content, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const exportTime = new Date().toISOString();
    const snapshot = {
      ...state,
      meta: {
        ...state.meta,
        lastExportAt: exportTime
      }
    };
    setState(snapshot);
    downloadTextFile(
      `placement-os-2027-${exportTime.slice(0, 10)}.json`,
      JSON.stringify(snapshot, null, 2),
      'application/json'
    );
    addToast('JSON backup exported ✓', 'success');
  };

  const handleReloadFeed = () => {
    setState((prev) => mergeFeedDatasetIntoState(prev, jobsFeed));
    addToast(`Reloaded stored feed dataset (${jobsFeed.jobsCount || 0} jobs) ✓`, 'success');
  };

  const handleReevaluateJobs = () => {
    setState((prev) => ({
      ...prev,
      jobs: reevaluateAllGate2Jobs(prev.jobs, prev.settings)
    }));
    addToast('Re-evaluated job eligibility with current Settings ✓', 'success');
  };

  const renderView = () => {
    switch (view) {
      case 'today':
        return (
          <TodayView
            state={state}
            mutateState={mutateState}
            onNavigate={setView}
            showWelcomeBack={showWelcomeBack}
            onDismissWelcomeBack={() => setShowWelcomeBack(false)}
            onExportJson={handleExportJson}
          />
        );
      case 'jobs':
        return (
          <JobsView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            onNavigate={setView}
            sourceHealth={sourceHealth}
            failedFetches={failedFetches}
            onReloadFeed={handleReloadFeed}
            onReevaluateJobs={handleReevaluateJobs}
          />
        );
      case 'applications':
        return (
          <ApplicationsView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            onExportJson={handleExportJson}
            downloadTextFile={downloadTextFile}
          />
        );
      case 'outreach':
        return (
          <OutreachView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            downloadTextFile={downloadTextFile}
          />
        );
      case 'preparation':
        return (
          <PreparationView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
          />
        );
      case 'opportunities':
        return (
          <OpportunitiesView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            downloadTextFile={downloadTextFile}
          />
        );
      case 'settings':
        return (
          <SettingsView
            state={state}
            setState={setState}
            mutateState={mutateState}
            addToast={addToast}
            onExportJson={handleExportJson}
            downloadTextFile={downloadTextFile}
            onReevaluateJobs={handleReevaluateJobs}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="shell">
      <header className="hdr mvp-header">
        <div className="mvp-brand">
          <div className="mvp-avatar">AS</div>
          <div>
            <div className="mvp-brand-title">Placement OS 2027</div>
            <div className="mvp-brand-sub">
              {state.settings?.college || 'KIIT University'} · {state.settings?.graduationYear || 2027} · Local Browser Store
            </div>
          </div>
        </div>

        <div className="hdr-actions mvp-header-actions">
          <button
            className="btn btn-ghost btn-xs"
            onClick={handleExportJson}
            data-testid="header-export-json"
          >
            Export JSON
          </button>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => setView('settings')}
          >
            Settings
          </button>
        </div>
      </header>

      <nav className="nav mvp-nav" aria-label="Primary Navigation">
        {MVP_VIEWS.map((v) => (
          <button
            key={v.id}
            className={`ntab ${view === v.id ? 'active' : ''}`}
            onClick={() => setView(v.id)}
            data-testid={`nav-${v.id}`}
          >
            {v.label}
          </button>
        ))}
      </nav>

      <main className="main">
        {storageError && (
          <div className="mvp-banner mvp-banner-warn" role="alert" style={{ marginBottom: '14px' }}>
            <div><strong>Storage error:</strong> {storageError}</div>
            <button className="btn btn-primary btn-xs" onClick={handleExportJson}>
              Export Backup
            </button>
          </div>
        )}
        {renderView()}
      </main>

      <ToastNotifier toast={toast} />
    </div>
  );
}
