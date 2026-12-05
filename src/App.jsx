import { useCallback, useEffect, useRef, useState } from 'react';
import ToastNotifier from './components/cockpit/ToastNotifier';
import RouteErrorBoundary from './components/shared/RouteErrorBoundary';
import { StateBanner } from './components/shared/StatePatterns';
import TodayView from './views/mvp/TodayView';
import JobsView from './views/mvp/JobsView';
import ApplicationsView from './views/mvp/ApplicationsView';
import OutreachView from './views/mvp/OutreachView';
import PreparationView from './views/mvp/PreparationView';
import OpportunitiesView from './views/mvp/OpportunitiesView';
import SettingsView from './views/mvp/SettingsView';
import DsaShellView from './views/mvp/DsaShellView';
import LearningShellView from './views/mvp/LearningShellView';
import ProjectsShellView from './views/mvp/ProjectsShellView';
import ConnectionsShellView from './views/mvp/ConnectionsShellView';
import companiesSeed from '../data/companies.seed.json';
import initialSourceHealth from '../data/source-health.json';
import initialFailedFetches from '../data/failed-fetches.json';
import { runCompanyDiscoveryBatch } from './domain/atsAdapters';
import {
  PRIMARY_ROUTES,
  SECONDARY_ROUTES,
  formatRouteHash,
  getRouteMeta,
  parseRouteFromHash,
  parseRouteParamsFromHash
} from './shell/routes';
import {
  applyStateMutation,
  createExportSnapshot,
  loadAppStateWithReport,
  loadReadOnlyFeedArtifact,
  mergeFeedIntoStateWithReport,
  normalizeUserError,
  reevaluateJobsInState,
  saveAppState,
  shouldShowWelcomeBack
} from './services/dataAccess';

function handleHorizontalNavKeyDown(e, items, currentIndex) {
  if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  let nextIdx = currentIndex;
  if (e.key === 'ArrowRight') nextIdx = (currentIndex + 1) % items.length;
  else if (e.key === 'ArrowLeft') nextIdx = (currentIndex - 1 + items.length) % items.length;
  else if (e.key === 'Home') nextIdx = 0;
  else if (e.key === 'End') nextIdx = items.length - 1;
  const target = items[nextIdx];
  if (target) target.focus();
}

export default function App() {
  const initialHash = typeof window !== 'undefined' ? window.location.hash : '';
  const initialRoute = parseRouteFromHash(initialHash);
  const [view, setView] = useState(initialRoute.routeId);
  const [routeParams, setRouteParams] = useState(() => parseRouteParamsFromHash(initialHash));
  const [unknownRouteNotice, setUnknownRouteNotice] = useState(
    initialRoute.isUnknown ? initialRoute.requestedSegment : ''
  );
  const [routeResetKey, setRouteResetKey] = useState(0);
  const primaryNavRef = useRef(null);
  const secondaryNavRef = useRef(null);

  // Evaluate welcome-back (>48h) against stored lastVisitedAt before updating timestamp
  const [initialBundle] = useState(() => {
    const loadReport = loadAppStateWithReport();
    const loaded = loadReport.state;
    const welcomeBack = shouldShowWelcomeBack(loaded.meta?.lastVisitedAt);
    const updated = {
      ...loaded,
      meta: {
        ...loaded.meta,
        lastVisitedAt: new Date().toISOString()
      }
    };
    return {
      state: updated,
      welcomeBack,
      loadWarning: loadReport.ok ? null : loadReport.warning,
      skipInitialSave: !loadReport.ok,
      canAutoLoadFeed: loadReport.ok
    };
  });

  const [state, setState] = useState(initialBundle.state);
  const [sourceHealthState, setSourceHealthState] = useState(initialSourceHealth);
  const [failedFetchesState, setFailedFetchesState] = useState(initialFailedFetches);
  const [refreshingFeed, setRefreshingFeed] = useState(false);
  const [showWelcomeBack, setShowWelcomeBack] = useState(initialBundle.welcomeBack);
  const [storageError, setStorageError] = useState(initialBundle.loadWarning);
  const skipNextSaveRef = useRef(initialBundle.skipInitialSave);
  const [toast, setToast] = useState(null);

  const navigateTo = useCallback((routeId, params = null) => {
    const targetHash = formatRouteHash(routeId, params);
    const parsed = parseRouteFromHash(targetHash);
    setUnknownRouteNotice('');
    setView(parsed.routeId);
    setRouteParams(params && typeof params === 'object' ? params : {});
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const syncFromHash = () => {
      const parsed = parseRouteFromHash(window.location.hash);
      setView(parsed.routeId);
      setRouteParams(parseRouteParamsFromHash(window.location.hash));
      setUnknownRouteNotice(parsed.isUnknown ? parsed.requestedSegment : '');
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, []);

  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    const res = saveAppState(state);
    if (!res.ok) {
      setStorageError(res.error);
    } else {
      setStorageError(null);
    }
  }, [state]);

  useEffect(() => {
    if (!initialBundle.canAutoLoadFeed) return undefined;
    let active = true;
    loadReadOnlyFeedArtifact().then((res) => {
      if (!active) return;
      if (res.sourceHealth) setSourceHealthState(res.sourceHealth);
      if (res.failedFetches) setFailedFetchesState(res.failedFetches);
      if (res.ok && res.feed) {
        const feedStamp = res.feed.lastSuccessfulRefresh || res.feed.lastAttempt || '';
        setState((prev) => {
          const loadedStamp = prev.meta?.lastLoadedFeedAt || '';
          if (feedStamp && loadedStamp && loadedStamp >= feedStamp && prev.jobs.length > 0) {
            return prev;
          }
          return mergeFeedIntoStateWithReport(prev, res.feed, res.sourceHealth, {
            trigger: 'scheduled_feed'
          }).nextState;
        });
      }
    });
    return () => {
      active = false;
    };
  }, [initialBundle.canAutoLoadFeed]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const addToast = useCallback((message, tone = 'info') => {
    const color =
      tone === 'success'
        ? 'var(--green)'
        : tone === 'warning'
          ? 'var(--amber)'
          : tone === 'error'
            ? '#f87171'
            : 'var(--electric)';
    setToast({ message, color });
  }, []);

  const mutateState = useCallback((fn) => {
    setState((prev) => applyStateMutation(prev, fn));
  }, []);

  const downloadTextFile = useCallback((filename, content, mimeType) => {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      throw new Error('Browser download API is unavailable.');
    }
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  }, []);

  const handleExportJson = () => {
    try {
      const { snapshot, filename, jsonContent } = createExportSnapshot(state);
      const generated = downloadTextFile(filename, jsonContent, 'application/json');
      if (!generated) {
        throw new Error('JSON export file could not be generated.');
      }
      setState(snapshot);
      addToast('JSON backup exported ✓', 'success');
    } catch (err) {
      const normalized = normalizeUserError(err, 'Failed to export JSON backup.');
      addToast(normalized.message, 'error');
    }
  };

  const handleReloadFeed = async () => {
    setRefreshingFeed(true);
    try {
      const res = await loadReadOnlyFeedArtifact();
      if (!res.ok || !res.feed) {
        addToast('Read-only feed artifact (/data/jobs_feed.json) unavailable', 'warning');
        return;
      }
      if (res.sourceHealth) setSourceHealthState(res.sourceHealth);
      if (res.failedFetches) setFailedFetchesState(res.failedFetches);
      let reportRef = null;
      setState((prev) => {
        const merged = mergeFeedIntoStateWithReport(prev, res.feed, res.sourceHealth, {
          trigger: 'manual_feed_reload'
        });
        reportRef = merged.refreshRun;
        return merged.nextState;
      });
      const c = reportRef?.counts || {};
      addToast(
        `Merged read-only feed: +${c.new || 0} new, ${c.updated || 0} updated, ${c.confirmedActive || 0} active ✓`,
        'success'
      );
    } finally {
      setRefreshingFeed(false);
    }
  };

  const handleRunLiveRefresh = async () => {
    setRefreshingFeed(true);
    try {
      const nowIso = new Date().toISOString();
      const verified = companiesSeed.filter((c) => c.source_status === 'verified_active');
      const batch = await runCompanyDiscoveryBatch(verified, { nowIso, settings: state.settings });

      const healthSources = batch.results.map((r) => ({
        sourceName: r.companyName,
        atsType: r.atsProvider,
        lastAttempt: nowIso,
        lastSuccessfulFetch: r.ok ? nowIso : null,
        errorCount: r.ok ? 0 : 1,
        lastError: r.ok ? null : r.error,
        jobsReturned: r.rawCount || 0,
        jobsAfterFilters: (r.jobs || []).length,
        status: r.ok ? 'healthy' : 'error'
      }));
      const failures = batch.results
        .filter((r) => !r.ok)
        .map((r) => ({
          timestamp: nowIso,
          sourceName: r.companyName,
          atsType: r.atsProvider,
          error: r.error,
          retainedPreviousCount: 0
        }));

      const nextHealthPayload = { updatedAt: nowIso, sources: healthSources };
      const nextFailedPayload = { failures: [...failures, ...(failedFetchesState?.failures || [])].slice(0, 100) };
      setSourceHealthState(nextHealthPayload);
      setFailedFetchesState(nextFailedPayload);

      const feedPayload = {
        lastAttempt: nowIso,
        lastSuccessfulRefresh: batch.counts.verified_active > 0 ? nowIso : state.meta?.lastJobRefreshAt,
        jobs: batch.jobs
      };

      let report = null;
      setState((prev) => {
        const merged = mergeFeedIntoStateWithReport(prev, feedPayload, nextHealthPayload, {
          nowIso,
          trigger: 'manual_live'
        });
        report = merged.refreshRun;
        return merged.nextState;
      });

      if (batch.counts.verified_active === 0) {
        addToast('All live ATS sources failed (CORS or network error). Existing jobs preserved.', 'warning');
      } else {
        const c = report?.counts || {};
        addToast(
          `Live refresh: +${c.new || 0} new, ${c.updated || 0} updated, ${c.failedSources || 0} failed source(s)`,
          c.failedSources > 0 ? 'warning' : 'success'
        );
      }
    } finally {
      setRefreshingFeed(false);
    }
  };

  const handleReevaluateJobs = () => {
    setState((prev) => reevaluateJobsInState(prev));
    addToast('Re-evaluated job eligibility with current Settings ✓', 'success');
  };

  const handleRouteErrorReport = useCallback(
    (routeId, err) => {
      const normalized = normalizeUserError(err);
      console.error(`[RouteError:${routeId}]`, err);
      addToast(`Error in ${routeId}: ${normalized.message}`, 'error');
    },
    [addToast]
  );

  const currentRouteMeta = getRouteMeta(view);

  const renderView = () => {
    switch (view) {
      case 'today':
        return (
          <TodayView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            onNavigate={navigateTo}
            showWelcomeBack={showWelcomeBack}
            onDismissWelcomeBack={() => setShowWelcomeBack(false)}
            onExportJson={handleExportJson}
            sourceHealth={sourceHealthState}
            failedFetches={failedFetchesState}
          />
        );
      case 'jobs':
        return (
          <JobsView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            onNavigate={navigateTo}
            sourceHealth={sourceHealthState}
            failedFetches={failedFetchesState}
            refreshingFeed={refreshingFeed}
            onReloadFeed={handleReloadFeed}
            onRunLiveRefresh={handleRunLiveRefresh}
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
      case 'dsa':
        return (
          <DsaShellView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            onNavigate={navigateTo}
            focusedTopic={routeParams.topic || ''}
          />
        );
      case 'learning':
        return (
          <LearningShellView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            onNavigate={navigateTo}
            focusedTopic={routeParams.topic || ''}
          />
        );
      case 'projects':
        return (
          <ProjectsShellView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            onNavigate={navigateTo}
          />
        );
      case 'connections':
        return (
          <ConnectionsShellView
            state={state}
            mutateState={mutateState}
            addToast={addToast}
            companies={state.companies?.length ? state.companies : companiesSeed}
            sourceHealth={sourceHealthState}
            failedFetches={failedFetchesState}
            refreshingFeed={refreshingFeed}
            onReloadFeed={handleReloadFeed}
            onRunLiveRefresh={handleRunLiveRefresh}
            onExportJson={handleExportJson}
            onNavigate={navigateTo}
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
      <a href="#main-content" className="mvp-skip-link">
        Skip to main content
      </a>

      <header className="hdr mvp-header">
        <div className="mvp-brand">
          <div className="mvp-avatar" aria-hidden="true">AS</div>
          <div>
            <div className="mvp-brand-title">Placement OS 2027</div>
            <div className="mvp-brand-sub">
              {state.settings?.college || 'KIIT University'} · {state.settings?.graduationYear || 2027} · Local Browser Store
            </div>
          </div>
        </div>

        <div className="hdr-actions mvp-header-actions">
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={handleExportJson}
            data-testid="header-export-json"
          >
            Export JSON
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => navigateTo('settings')}
          >
            Settings
          </button>
        </div>
      </header>

      <nav ref={primaryNavRef} className="nav mvp-nav" aria-label="Primary Navigation">
        {PRIMARY_ROUTES.map((v, idx) => (
          <button
            key={v.id}
            type="button"
            className={`ntab ${view === v.id ? 'active' : ''}`}
            aria-current={view === v.id ? 'page' : undefined}
            title={v.description}
            onClick={() => navigateTo(v.id)}
            onKeyDown={(e) => {
              const buttons = primaryNavRef.current?.querySelectorAll('button') || [];
              handleHorizontalNavKeyDown(e, buttons, idx);
            }}
            data-testid={`nav-${v.id}`}
          >
            {v.label}
          </button>
        ))}
      </nav>

      <nav ref={secondaryNavRef} className="mvp-subnav" aria-label="Secondary Navigation">
        <span className="mvp-subnav-label">Workspace tools:</span>
        {SECONDARY_ROUTES.map((v, idx) => (
          <button
            key={v.id}
            type="button"
            className={`mvp-subnav-btn ${view === v.id ? 'active' : ''}`}
            aria-current={view === v.id ? 'page' : undefined}
            title={v.description}
            onClick={() => navigateTo(v.id)}
            onKeyDown={(e) => {
              const buttons = secondaryNavRef.current?.querySelectorAll('button') || [];
              handleHorizontalNavKeyDown(e, buttons, idx);
            }}
            data-testid={`nav-${v.id}`}
          >
            {v.label}
          </button>
        ))}
      </nav>

      <main id="main-content" className="main" tabIndex={-1}>
        {storageError && (
          <div style={{ marginBottom: '14px' }}>
            <StateBanner
              tone="warn"
              title="Storage error"
              message={storageError}
              actionLabel="Export Backup"
              onAction={handleExportJson}
              testId="storage-error-banner"
            />
          </div>
        )}

        {unknownRouteNotice && (
          <div style={{ marginBottom: '14px' }}>
            <StateBanner
              tone="info"
              title="Route not found"
              message={`Unknown route "${unknownRouteNotice}" resolved safely to Today.`}
              onDismiss={() => setUnknownRouteNotice('')}
              testId="unknown-route-banner"
            />
          </div>
        )}

        <RouteErrorBoundary
          key={`${view}-${routeResetKey}`}
          routeId={view}
          routeLabel={currentRouteMeta.label}
          onResetRoute={() => setRouteResetKey((k) => k + 1)}
          onGoHome={() => navigateTo('today')}
          onReportError={handleRouteErrorReport}
        >
          {renderView()}
        </RouteErrorBoundary>
      </main>

      <div aria-live="polite" aria-atomic="true">
        <ToastNotifier toast={toast} />
      </div>
    </div>
  );
}
