import { useCallback, useEffect, useRef, useState } from 'react';
import ToastNotifier from './components/cockpit/ToastNotifier';
import RouteErrorBoundary from './components/shared/RouteErrorBoundary';
import CommandPalette from './components/shared/CommandPalette';
import AiCoachDrawer from './components/shared/AiCoachDrawer';
import { StateBanner } from './components/shared/StatePatterns';
import TodayView from './views/mvp/TodayView';
import JobsView from './views/mvp/JobsView';
import ApplicationsView from './views/mvp/ApplicationsView';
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
  SIDEBAR_SECTIONS,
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

function NavIcon({ routeId }) {
  const props = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true'
  };
  switch (routeId) {
    case 'today':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case 'jobs':
      return (
        <svg {...props}>
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
        </svg>
      );
    case 'applications':
      return (
        <svg {...props}>
          <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path d="M9 12h6M9 16h4" />
        </svg>
      );
    case 'opportunities':
      return (
        <svg {...props}>
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M6 4h12v7a6 6 0 0 1-12 0V4z" />
          <path d="M12 17v4M8 21h8" />
        </svg>
      );
    case 'dsa':
      return (
        <svg {...props}>
          <circle cx="12" cy="5" r="2.5" />
          <circle cx="6" cy="18" r="2.5" />
          <circle cx="18" cy="18" r="2.5" />
          <path d="M10.5 7 7 15.5M13.5 7 17 15.5M8.5 18h7" />
        </svg>
      );
    case 'learning':
      return (
        <svg {...props}>
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
        </svg>
      );
    case 'projects':
      return (
        <svg {...props}>
          <path d="M12 2 3 7l9 5 9-5-9-5z" />
          <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
        </svg>
      );
    case 'connections':
      return (
        <svg {...props}>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
  }
}

function handleVerticalNavKeyDown(e, items, currentIndex) {
  if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  let nextIdx = currentIndex;
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') nextIdx = (currentIndex + 1) % items.length;
  else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') nextIdx = (currentIndex - 1 + items.length) % items.length;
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const sidebarNavRef = useRef(null);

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
  const sidebarCollapsed = Boolean(state?.userPreferences?.sidebarCollapsed);

  const navigateTo = useCallback((routeId, params = null) => {
    const targetHash = formatRouteHash(routeId, params);
    const parsed = parseRouteFromHash(targetHash);
    const mergedParams = parseRouteParamsFromHash(targetHash);
    setUnknownRouteNotice('');
    setView(parsed.routeId);
    setRouteParams(mergedParams);
    setMobileMenuOpen(false);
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
    const onGlobalKeyDown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAiDrawerOpen(false);
        setCommandPaletteOpen((prev) => !prev);
      } else if (mod && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setCommandPaletteOpen(false);
        setAiDrawerOpen((prev) => !prev);
      } else if (e.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
      window.removeEventListener('keydown', onGlobalKeyDown);
    };
  }, [mobileMenuOpen]);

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

  const toggleSidebarCollapsed = () => {
    mutateState((draft) => {
      if (!draft.userPreferences) draft.userPreferences = {};
      draft.userPreferences.sidebarCollapsed = !draft.userPreferences.sidebarCollapsed;
    });
  };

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
            initialPanel={routeParams.panel || ''}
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
            onNavigate={navigateTo}
            initialTab={routeParams.tab || 'pipeline'}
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
            onNavigate={navigateTo}
          />
        );
      default:
        return null;
    }
  };

  let runningNavIndex = -1;

  return (
    <div className={`app-layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <a href="#main-content" className="mvp-skip-link">
        Skip to main content
      </a>

      {mobileMenuOpen && (
        <div
          className="sidebar-mobile-backdrop"
          role="presentation"
          onClick={() => setMobileMenuOpen(false)}
          data-testid="mobile-nav-backdrop"
        />
      )}

      <aside
        className={`app-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileMenuOpen ? 'mobile-open' : ''}`}
        aria-label="Sidebar Navigation"
        data-testid="app-sidebar"
      >
        <div className="sidebar-brand">
          <div className="mvp-avatar" aria-hidden="true">AS</div>
          {!sidebarCollapsed && (
            <div style={{ minWidth: 0 }}>
              <div className="mvp-brand-title">Placement OS 2027</div>
              <div className="mvp-brand-sub">
                {state.settings?.college || 'KIIT'} · Local Store
              </div>
            </div>
          )}
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            data-testid="sidebar-collapse-toggle"
          >
            {sidebarCollapsed ? '»' : '«'}
          </button>
        </div>

        <nav ref={sidebarNavRef} className="sidebar-nav" aria-label="Primary Navigation">
          {SIDEBAR_SECTIONS.map((sec) => (
            <div key={sec.id} className="sidebar-section">
              {sec.label && !sidebarCollapsed && (
                <div className="sidebar-section-label">{sec.label}</div>
              )}
              {sec.items.map((v) => {
                runningNavIndex += 1;
                const currentItemIndex = runningNavIndex;
                const isActive = view === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    title={sidebarCollapsed ? `${v.label} — ${v.description}` : v.description}
                    onClick={() => navigateTo(v.id)}
                    onKeyDown={(e) => {
                      const buttons = sidebarNavRef.current?.querySelectorAll('button.sidebar-nav-item') || [];
                      handleVerticalNavKeyDown(e, buttons, currentItemIndex);
                    }}
                    data-testid={`nav-${v.id}`}
                  >
                    <span className="sidebar-nav-icon">
                      <NavIcon routeId={v.id} />
                    </span>
                    {!sidebarCollapsed && <span className="sidebar-nav-label">{v.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          {!sidebarCollapsed && (
            <div className="mvp-muted-note" style={{ fontSize: '11px' }}>
              Local Browser Store · <code>Ctrl+K</code>
            </div>
          )}
        </div>
      </aside>

      <div className="app-workspace">
        <header className="app-topbar">
          <div className="app-topbar-left">
            <button
              type="button"
              className="btn btn-ghost btn-xs mobile-nav-toggle"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              data-testid="mobile-nav-toggle"
            >
              Menu
            </button>
            <div className="app-topbar-title-wrap">
              <span className="app-topbar-title">{currentRouteMeta.label}</span>
              <span className="app-topbar-sub">{currentRouteMeta.gate}</span>
            </div>
          </div>

          <div className="app-topbar-actions">
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setCommandPaletteOpen(true)}
              data-testid="open-command-palette-btn"
              title="Quick jump & search (Ctrl+K)"
            >
              Search <kbd className="cmd-kbd-inline">Ctrl+K</kbd>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setAiDrawerOpen(true)}
              data-testid="open-ai-drawer-btn"
              title="Contextual Local AI Coach (Ctrl+J)"
            >
              AI Coach <kbd className="cmd-kbd-inline">Ctrl+J</kbd>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={handleExportJson}
              data-testid="header-export-json"
            >
              Export JSON
            </button>
          </div>
        </header>

        <main id="main-content" className="app-main" tabIndex={-1}>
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
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        state={state}
        onNavigate={navigateTo}
        onExportJson={handleExportJson}
        onOpenAi={() => setAiDrawerOpen(true)}
      />

      <AiCoachDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        view={view}
        state={state}
        onNavigate={navigateTo}
      />

      <div aria-live="polite" aria-atomic="true">
        <ToastNotifier toast={toast} />
      </div>
    </div>
  );
}
