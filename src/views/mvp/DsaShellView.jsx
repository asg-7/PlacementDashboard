import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, StateBanner } from '../../components/shared/StatePatterns';
import SlideOverDrawer from '../../components/shared/SlideOverDrawer';
import DsaMindmapPanel from '../../components/shared/DsaMindmapPanel';
import ProblemDetailPanel from '../../components/shared/ProblemDetailPanel';
import {
  DEFAULT_REVISION_INTERVALS,
  DSA_PATTERNS,
  SQL_TOPICS,
  completeRevisionInDraft,
  computePatternHealthMap,
  computeSqlHealthMap,
  getRevisionQueue,
  logDsaAttemptInDraft,
  mergeDsaProblemsNonDestructiveInDraft,
  normalizePatternName,
  normalizeSqlTopicName,
  parseRevisionIntervals,
  rescheduleRevisionInDraft
} from '../../domain/learningAndDsa';
import {
  PLATFORM_CONNECTOR_REGISTRY,
  importPlatformSubmissionsInDraft,
  parseUserExportSubmissions,
  syncCodeforcesAccount,
  syncNeetcodeGithubRepo,
  upsertPlatformConnectionInDraft,
  verifyCodeforcesHandle
} from '../../domain/platformConnectors';
import { neetcodeTopics } from '../../data/neetcode150';
import { dsaPatternsData } from '../../data/dsaPatterns';
import { SQL_DIALECTS } from '../../data/sqlPatterns';
import { normalizeUrlKey } from '../../domain/canonicalModel';

const HEALTH_BADGE_MAP = {
  Weak: 'not_eligible',
  Developing: 'warn',
  Strong: 'likely_eligible',
  'Insufficient data': 'neutral',
  'Not started': 'neutral'
};

export default function DsaShellView({ state, mutateState, addToast, onNavigate, focusedTopic = '' }) {
  const initialMode = String(focusedTopic || '').toLowerCase().includes('sql') ? 'sql' : 'dsa';
  const initialPattern =
    focusedTopic && DSA_PATTERNS.some((p) => p.toLowerCase() === focusedTopic.toLowerCase())
      ? normalizePatternName(focusedTopic)
      : 'all';

  const [domainMode, setDomainMode] = useState(initialMode); // 'dsa' | 'sql'
  const [subTab, setSubTab] = useState('mindmap'); // 'mindmap' | 'problems' | 'health' | 'revision' | 'sync'
  const [patternFilter, setPatternFilter] = useState(initialPattern);
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [addFormTab, setAddFormTab] = useState('single'); // 'single' | 'batch'
  const [expandedProblemId, setExpandedProblemId] = useState(null);
  const [selectedProblemState, setSelectedProblemState] = useState(null);
  const [rescheduleDates, setRescheduleDates] = useState({});
  const [patternOverrides, setPatternOverrides] = useState({});
  const [intervalsDraft, setIntervalsDraft] = useState(() =>
    (state?.userPreferences?.revisionIntervalsDays || DEFAULT_REVISION_INTERVALS).join(', ')
  );

  // Platform Sync state
  const [lcHandle, setLcHandle] = useState(() => state?.userPreferences?.dsaProfiles?.leetcode || '');
  const [hrHandle, setHrHandle] = useState(() => state?.userPreferences?.dsaProfiles?.hackerrank || '');
  const [cfHandleInput, setCfHandleInput] = useState(
    () =>
      (state?.platformConnections || []).find((c) => c.provider === 'codeforces')?.handle ||
      state?.userPreferences?.dsaProfiles?.codeforces ||
      ''
  );
  const [cfPendingProfile, setCfPendingProfile] = useState(null);
  const [cfBusy, setCfBusy] = useState(false);
  const [cfError, setCfError] = useState('');

  const [ncRepoInput, setNcRepoInput] = useState(
    () =>
      (state?.platformConnections || []).find((c) => c.provider === 'neetcode_github_sync')?.handle ||
      'asg-7/neetcode-submissions'
  );
  const [ncAcceptedOnly, setNcAcceptedOnly] = useState(false);
  const [ncBusy, setNcBusy] = useState(false);

  const [exportRawText, setExportRawText] = useState('');
  const [exportProvider, setExportProvider] = useState('leetcode');
  const [exportPreview, setExportPreview] = useState(null);

  const [batchPasteText, setBatchPasteText] = useState('');
  const [batchSolveType, setBatchSolveType] = useState('independent');
  const [batchLang, setBatchLang] = useState('Python');

  const todayIso = new Date().toISOString().slice(0, 10);
  const allProblems = useMemo(() => state?.dsaProblems || [], [state?.dsaProblems]);
  const allAttempts = useMemo(() => state?.dsaAttempts || [], [state?.dsaAttempts]);
  const platformConnections = useMemo(() => state?.platformConnections || [], [state?.platformConnections]);
  const platformSubmissions = useMemo(() => state?.platformSubmissions || [], [state?.platformSubmissions]);

  const domainProblems = useMemo(
    () => allProblems.filter((p) => (p.domain || 'dsa') === domainMode),
    [allProblems, domainMode]
  );

  const domainAttempts = useMemo(
    () => allAttempts.filter((a) => (a.domain || 'dsa') === domainMode),
    [allAttempts, domainMode]
  );

  const weakThresholdPct =
    domainMode === 'sql'
      ? Number(state?.userPreferences?.sqlWeakThresholdPct) || 50
      : Number(state?.userPreferences?.weakPatternThresholdPct) || 50;

  const revisionIntervals = useMemo(
    () => parseRevisionIntervals(state?.userPreferences?.revisionIntervalsDays || DEFAULT_REVISION_INTERVALS),
    [state?.userPreferences?.revisionIntervalsDays]
  );

  const patternReport = useMemo(
    () =>
      domainMode === 'sql'
        ? computeSqlHealthMap(allProblems, allAttempts, {
            todayIso,
            patternOverrides,
            weakThresholdPct
          })
        : computePatternHealthMap(allProblems, allAttempts, {
            todayIso,
            patternOverrides,
            weakThresholdPct
          }),
    [allProblems, allAttempts, domainMode, todayIso, patternOverrides, weakThresholdPct]
  );

  const revisionQueue = useMemo(
    () => getRevisionQueue(domainProblems, todayIso),
    [domainProblems, todayIso]
  );

  const activePatternList = domainMode === 'sql' ? SQL_TOPICS : DSA_PATTERNS;

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const normFn = domainMode === 'sql' ? normalizeSqlTopicName : normalizePatternName;
    return domainProblems.filter((p) => {
      if (patternFilter !== 'all') {
        const mapped = [normFn(p.primaryPattern), ...(p.secondaryPatterns || []).map(normFn)];
        if (!mapped.includes(patternFilter)) return false;
      }
      if (q) {
        const hay = `${p.title} ${p.platformId || ''} ${p.primaryPattern} ${p.technique || ''} ${(p.aliases || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [domainProblems, domainMode, patternFilter, search]);

  const selectedDetailProblem = useMemo(() => {
    if (!selectedProblemState) return null;
    if (selectedProblemState.canonicalId) {
      const live = allProblems.find(
        (p) => (p.canonicalProblemId || p.id) === selectedProblemState.canonicalId
      );
      if (live) return live;
    }
    return selectedProblemState.fallback || null;
  }, [selectedProblemState, allProblems]);

  const handleLoadStarterProblems = () => {
    const starterList = [];
    for (const group of neetcodeTopics.slice(0, 5)) {
      for (const prob of group.problems.slice(0, 3)) {
        starterList.push({
          id: prob.id,
          canonicalProblemId: prob.id,
          domain: 'dsa',
          platform: 'LeetCode',
          platformId: prob.id,
          title: prob.title,
          url: prob.link,
          difficulty: prob.difficulty ? `${prob.difficulty[0].toUpperCase()}${prob.difficulty.slice(1)}` : 'Medium',
          primaryPattern: normalizePatternName(prob.pattern),
          language: 'Python',
          masteryState: 'not_started'
        });
      }
    }
    let counts = { added: 0, preserved: 0 };
    mutateState?.((draft) => {
      counts = mergeDsaProblemsNonDestructiveInDraft(draft, starterList);
    });
    addToast?.(`Imported ${counts.added} starter problems (${counts.preserved} existing preserved) ✓`, 'success');
  };

  const handleSaveIntervals = (e) => {
    e.preventDefault();
    const parsed = parseRevisionIntervals(intervalsDraft);
    mutateState?.((draft) => {
      if (!draft.userPreferences) draft.userPreferences = {};
      draft.userPreferences.revisionIntervalsDays = parsed;
    });
    setIntervalsDraft(parsed.join(', '));
    addToast?.(`Spaced-repetition intervals updated: ${parsed.join(', ')} days ✓`, 'success');
  };

  const handleLogNewAttempt = (e) => {
    e.preventDefault();
    const form = e.target;
    const title = form.title.value.trim();
    if (!title) {
      addToast?.('Problem title is required', 'warning');
      return;
    }

    const secondaryRaw = form.secondaryPatterns.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const rtPct = form.runtimePercentile?.value !== '' && form.runtimePercentile?.value !== undefined
      ? Number(form.runtimePercentile.value)
      : null;

    mutateState?.((draft) => {
      logDsaAttemptInDraft(draft, {
        domain: domainMode,
        title,
        platform: form.platform.value,
        platformId: form.platformId.value.trim(),
        url: form.url.value.trim(),
        difficulty: form.difficulty.value,
        primaryPattern: form.primaryPattern.value,
        secondaryPatterns: secondaryRaw,
        technique: form.technique?.value?.trim() || '',
        dialect: form.dialect?.value || '',
        queryText: form.queryText?.value?.trim() || '',
        language: form.language.value,
        solveType: form.solveType.value,
        runtimePercentile: Number.isFinite(rtPct) ? rtPct : null,
        complexityTime: form.complexityTime.value.trim(),
        complexitySpace: form.complexitySpace.value.trim(),
        mistakeNotes: form.mistakeNotes.value.trim()
      });
    });

    form.reset();
    setShowAddForm(false);
    addToast?.(`Logged ${domainMode.toUpperCase()} attempt for "${title}" ✓`, 'success');
  };

  const handleSaveProfiles = (e) => {
    e.preventDefault();
    mutateState?.((draft) => {
      if (!draft.userPreferences) draft.userPreferences = {};
      draft.userPreferences.dsaProfiles = {
        ...(draft.userPreferences.dsaProfiles || {}),
        leetcode: lcHandle.trim(),
        hackerrank: hrHandle.trim()
      };
    });
    addToast?.('Saved LeetCode & HackerRank profile handles (manual confirmation mode) ✓', 'success');
  };

  const handleVerifyCodeforces = async (e) => {
    e.preventDefault();
    setCfError('');
    setCfPendingProfile(null);
    setCfBusy(true);
    const res = await verifyCodeforcesHandle(cfHandleInput);
    setCfBusy(false);
    if (!res.ok) {
      setCfError(res.error);
      mutateState?.((draft) => {
        upsertPlatformConnectionInDraft(draft, {
          id: 'conn-codeforces',
          provider: 'codeforces',
          connectionMode: 'public_handle',
          status: 'error',
          handle: cfHandleInput.trim(),
          lastAttemptAt: new Date().toISOString(),
          lastError: res.error
        });
      });
      return;
    }
    setCfPendingProfile(res.profile);
  };

  const handleConfirmAndSyncCodeforces = async () => {
    if (!cfPendingProfile) return;
    setCfBusy(true);
    setCfError('');
    const syncRes = await syncCodeforcesAccount(cfPendingProfile.handle);
    setCfBusy(false);
    if (!syncRes.ok) {
      setCfError(syncRes.error);
      mutateState?.((draft) => {
        upsertPlatformConnectionInDraft(draft, {
          id: 'conn-codeforces',
          provider: 'codeforces',
          connectionMode: 'public_handle',
          status: 'error',
          handle: cfPendingProfile.handle,
          lastAttemptAt: new Date().toISOString(),
          lastError: syncRes.error
        });
      });
      return;
    }

    let stats = { importedSubmissions: 0, skippedDuplicates: 0, newProblems: 0 };
    mutateState?.((draft) => {
      stats = importPlatformSubmissionsInDraft(draft, syncRes.submissions, {
        provider: 'codeforces',
        handle: syncRes.profile.handle
      });
      if (!draft.userPreferences) draft.userPreferences = {};
      draft.userPreferences.dsaProfiles = {
        ...(draft.userPreferences.dsaProfiles || {}),
        codeforces: syncRes.profile.handle
      };
      upsertPlatformConnectionInDraft(draft, {
        id: 'conn-codeforces',
        provider: 'codeforces',
        connectionMode: 'public_handle',
        status: 'connected',
        externalAccountId: syncRes.profile.externalAccountId,
        handle: syncRes.profile.handle,
        displayName: syncRes.profile.displayName,
        connectedAt: syncRes.syncedAt,
        lastAttemptAt: syncRes.syncedAt,
        lastSuccessAt: syncRes.syncedAt,
        lastSubmissionCursor: syncRes.submissions[0]?.submission?.externalSubmissionId || null,
        dataCoverage: ['user.info', 'user.status', 'user.rating'],
        lastError: '',
        ratingHistory: syncRes.ratingHistory,
        profileStats: syncRes.profile
      });
    });

    setCfPendingProfile(null);
    addToast?.(
      `Codeforces synced (${syncRes.profile.handle}): +${stats.importedSubmissions} submissions, +${stats.newProblems} new problems (${stats.skippedDuplicates} duplicates skipped) ✓`,
      'success'
    );
  };

  const handleSyncNeetcodeRepo = async (e) => {
    e.preventDefault();
    setNcBusy(true);
    const prevConn = platformConnections.find((c) => c.provider === 'neetcode_github_sync');
    const res = await syncNeetcodeGithubRepo(ncRepoInput, {
      etag: prevConn?.lastSubmissionCursor || null,
      userConfirmedAcceptedOnly: ncAcceptedOnly
    });
    setNcBusy(false);

    if (!res.ok) {
      mutateState?.((draft) => {
        upsertPlatformConnectionInDraft(draft, {
          id: 'conn-neetcode_github_sync',
          provider: 'neetcode_github_sync',
          connectionMode: 'public_handle',
          status: res.rateLimited ? 'stale' : 'error',
          handle: ncRepoInput.trim(),
          lastAttemptAt: new Date().toISOString(),
          lastError: res.error
        });
      });
      addToast?.(res.error, 'warning');
      return;
    }

    if (res.notModified) {
      addToast?.('NeetCode GitHub repo unchanged since last check (ETag 304) ✓', 'info');
      return;
    }

    let stats = { importedSubmissions: 0, skippedDuplicates: 0, newProblems: 0 };
    mutateState?.((draft) => {
      stats = importPlatformSubmissionsInDraft(draft, res.submissions, {
        provider: 'neetcode_github_sync',
        handle: res.repo
      });
      upsertPlatformConnectionInDraft(draft, {
        id: 'conn-neetcode_github_sync',
        provider: 'neetcode_github_sync',
        connectionMode: 'public_handle',
        status: 'partial',
        handle: res.repo,
        displayName: res.repo,
        lastAttemptAt: res.syncedAt,
        lastSuccessAt: res.syncedAt,
        lastSubmissionCursor: res.etag || null,
        dataCoverage: ['GitHub repo file tree'],
        lastError: res.submissions.length === 0 ? 'Repository currently has 0 synced solution files.' : ''
      });
    });
    addToast?.(
      `NeetCode GitHub Sync: +${stats.importedSubmissions} file(s), +${stats.newProblems} problem(s) ✓`,
      'success'
    );
  };

  const handlePreviewUserExport = () => {
    const res = parseUserExportSubmissions(exportRawText, exportProvider);
    if (!res.ok) {
      addToast?.(res.error, 'warning');
      setExportPreview(null);
      return;
    }
    const existingIds = new Set(platformSubmissions.map((s) => s.id));
    const dupCount = res.rows.filter((r) => existingIds.has(r.submission.id)).length;
    setExportPreview({ rows: res.rows, dupCount });
  };

  const handleConfirmUserExport = () => {
    if (!exportPreview) return;
    let stats = { importedSubmissions: 0, skippedDuplicates: 0, newProblems: 0 };
    mutateState?.((draft) => {
      stats = importPlatformSubmissionsInDraft(draft, exportPreview.rows, {
        provider: exportProvider,
        handle: 'user_export'
      });
    });
    setExportPreview(null);
    setExportRawText('');
    addToast?.(
      `Imported ${stats.importedSubmissions} submission(s) (${stats.skippedDuplicates} duplicates skipped) ✓`,
      'success'
    );
  };

  const handleBatchImportSolved = (e) => {
    e.preventDefault();
    const lines = batchPasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      addToast?.('Paste at least one problem title or LeetCode/HackerRank URL', 'warning');
      return;
    }

    const lookup = [];
    const walk = (node, catName) => {
      if (Array.isArray(node.problems)) {
        for (const p of node.problems) {
          lookup.push({ ...p, inferredPattern: normalizePatternName(catName || node.name) });
        }
      }
      if (Array.isArray(node.children)) node.children.forEach((c) => walk(c, catName));
    };
    dsaPatternsData.forEach((cat) => walk(cat, cat.name));
    for (const grp of neetcodeTopics) {
      for (const p of grp.problems) {
        lookup.push({ ...p, inferredPattern: normalizePatternName(p.pattern) });
      }
    }

    mutateState?.((draft) => {
      for (const line of lines) {
        const lineLower = line.toLowerCase();
        const lineUrlKey = line.startsWith('http') ? normalizeUrlKey(line) : '';
        const hit = lookup.find(
          (item) =>
            (lineUrlKey && normalizeUrlKey(item.link) === lineUrlKey) ||
            String(item.title || '').toLowerCase() === lineLower ||
            (item.link && lineLower.includes(String(item.link).replace('https://leetcode.com/problems/', '').replace(/\/$/, '')))
        );
        logDsaAttemptInDraft(draft, {
          domain: domainMode,
          id: hit?.id,
          canonicalProblemId: hit?.id,
          platform: line.includes('hackerrank') ? 'HackerRank' : line.includes('datalemur') ? 'DataLemur' : 'LeetCode',
          title: hit?.title || line,
          url: hit?.link || (line.startsWith('http') ? line : ''),
          primaryPattern:
            domainMode === 'sql'
              ? patternFilter !== 'all'
                ? patternFilter
                : 'Query foundations'
              : hit?.inferredPattern || (patternFilter !== 'all' ? patternFilter : 'Arrays & Hashing'),
          language: domainMode === 'sql' ? 'SQL' : batchLang,
          solveType: batchSolveType,
          notes: 'Logged via Quick-Paste Batch Import'
        });
      }
    });

    setBatchPasteText('');
    addToast?.(`Matched & logged ${lines.length} problem(s) into Mindmap & Pattern Health ✓`, 'success');
  };

  const cfConn = platformConnections.find((c) => c.provider === 'codeforces');
  const ncConn = platformConnections.find((c) => c.provider === 'neetcode_github_sync');

  const renderBatchPasteForm = () => (
    <form onSubmit={handleBatchImportSolved} style={{ marginTop: '12px' }} data-testid="dsa-batch-import-form">
      <div className="mvp-form-grid">
        <label className="mvp-field" style={{ gridColumn: 'span 2' }}>
          <span>Quick-Paste Solved Problem Titles or URLs (one per line)</span>
          <textarea
            rows={3}
            value={batchPasteText}
            onChange={(e) => setBatchPasteText(e.target.value)}
            placeholder={'Two Sum\nhttps://leetcode.com/problems/valid-parentheses/'}
            data-testid="dsa-batch-textarea"
          />
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <select aria-label="Batch Language" value={batchLang} onChange={(e) => setBatchLang(e.target.value)}>
            <option value="Python">Python</option>
            <option value="C">C</option>
            <option value="SQL">SQL</option>
          </select>
          <select aria-label="Batch Solve Type" value={batchSolveType} onChange={(e) => setBatchSolveType(e.target.value)}>
            <option value="independent">Independent</option>
            <option value="hint_used">Hint used</option>
            <option value="viewed_solution">Viewed solution</option>
          </select>
          <button type="submit" className="btn btn-primary btn-xs" data-testid="dsa-batch-submit-btn">
            Match Pattern &amp; Log Qs
          </button>
        </div>
      </div>
    </form>
  );

  return (
    <div className="mvp-page" data-testid="view-dsa-shell">
      <PageHeader
        gate="DSA & SQL Problem Solving"
        title="DSA Tracker & Pattern Map"
        subtitle="Interactive DSA & SQL mind maps, canonical deduplication, submission intelligence, and account sync."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="mvp-pill-row" role="group" aria-label="Switch DSA or SQL curriculum">
              <button
                type="button"
                className={`btn btn-sm ${domainMode === 'dsa' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  setDomainMode('dsa');
                  setPatternFilter('all');
                  setSelectedProblemState(null);
                }}
                data-testid="mode-switch-dsa"
              >
                DSA Mind Map
              </button>
              <button
                type="button"
                className={`btn btn-sm ${domainMode === 'sql' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  setDomainMode('sql');
                  setPatternFilter('all');
                  setSelectedProblemState(null);
                }}
                data-testid="mode-switch-sql"
              >
                SQL Mind Map
              </button>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setAddFormTab('single');
                setShowAddForm(!showAddForm);
              }}
              data-testid="toggle-dsa-form-btn"
            >
              {showAddForm ? 'Close Log Drawer' : '+ Log Attempt'}
            </button>
            {domainMode === 'dsa' && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleLoadStarterProblems}
                data-testid="load-starter-dsa-btn"
              >
                Load Starter NeetCode
              </button>
            )}
            {onNavigate && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('settings')}>
                Account Sync Hub →
              </button>
            )}
          </div>
        }
      />

      {focusedTopic && (
        <StateBanner
          tone="info"
          title="Role-Prep Topic Selected"
          message={`Focused from job preparation checklist: "${focusedTopic}". Pattern filter adjusted when matched.`}
          testId="focused-prep-topic"
        />
      )}

      {/* COMPACT SUMMARY STRIP */}
      <div className="mvp-stat-grid">
        <div className="card mvp-stat-card" style={{ padding: '10px 14px' }}>
          <div className="mvp-stat-label">Unique {domainMode.toUpperCase()} Problems</div>
          <div className="mvp-stat-value" style={{ fontSize: '20px' }} data-testid="dsa-unique-total">{patternReport.totals.uniqueProblems}</div>
        </div>
        <div className="card mvp-stat-card" style={{ padding: '10px 14px' }}>
          <div className="mvp-stat-label">Independently Solved</div>
          <div className="mvp-stat-value" style={{ fontSize: '20px', color: 'var(--green)' }} data-testid="dsa-independent-total">{patternReport.totals.uniqueIndependentSolved}</div>
        </div>
        <div className="card mvp-stat-card" style={{ padding: '10px 14px' }}>
          <div className="mvp-stat-label">Logged Attempts</div>
          <div className="mvp-stat-value" style={{ fontSize: '20px' }} data-testid="dsa-attempts-total">{domainAttempts.length}</div>
        </div>
        <div className="card mvp-stat-card" style={{ padding: '10px 14px' }}>
          <div className="mvp-stat-label">Weak / Revisions Due</div>
          <div className="mvp-stat-value" style={{ fontSize: '20px', color: revisionQueue.dueOrOverdue.length > 0 ? 'var(--amber)' : undefined }}>
            {patternReport.weakCount} / {revisionQueue.dueOrOverdue.length}
          </div>
        </div>
      </div>

      {/* CLEAN UNDERLINE SUB-TABS */}
      <div className="ui-tabs" role="tablist" aria-label="DSA and SQL sections">
        <button
          type="button"
          className={`ui-tab ${subTab === 'mindmap' ? 'active' : ''}`}
          onClick={() => setSubTab('mindmap')}
          data-testid="dsa-subtab-mindmap"
        >
          Mind Map ({domainMode.toUpperCase()})
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'problems' ? 'active' : ''}`}
          onClick={() => setSubTab('problems')}
          data-testid="dsa-subtab-problems"
        >
          Problems ({domainProblems.length})
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'health' ? 'active' : ''}`}
          onClick={() => setSubTab('health')}
          data-testid="dsa-subtab-health"
        >
          Pattern Health ({patternReport.weakCount} weak)
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'revision' ? 'active' : ''}`}
          onClick={() => setSubTab('revision')}
          data-testid="dsa-subtab-revision"
        >
          Revision Queue ({revisionQueue.dueOrOverdue.length})
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'sync' ? 'active' : ''}`}
          onClick={() => setSubTab('sync')}
          data-testid="dsa-subtab-sync"
        >
          Platform Sync ({platformConnections.filter((c) => c.status === 'connected').length} live)
        </button>
      </div>

      {/* LOG PROBLEM / QUICK BATCH PASTE TABBED PANEL */}
      {showAddForm && (
        <div className="card" data-testid="dsa-log-drawer-card">
          <div className="card-header-row" style={{ marginBottom: '10px' }}>
            <div className="ui-tabs" role="tablist">
              <button
                type="button"
                className={`ui-tab ${addFormTab === 'single' ? 'active' : ''}`}
                onClick={() => setAddFormTab('single')}
                data-testid="dsa-log-tab-single"
              >
                Single Attempt
              </button>
              <button
                type="button"
                className={`ui-tab ${addFormTab === 'batch' ? 'active' : ''}`}
                onClick={() => setAddFormTab('batch')}
                data-testid="dsa-log-tab-batch"
              >
                Quick Batch Paste
              </button>
            </div>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setShowAddForm(false)}>
              Close
            </button>
          </div>
          {addFormTab === 'batch' ? (
            <div>
              <p className="mvp-muted-note">
                Paste multiple solved LeetCode / HackerRank / SQL URLs or problem names to auto-map into your Mind Map at once.
              </p>
              {renderBatchPasteForm()}
            </div>
          ) : (
        <form onSubmit={handleLogNewAttempt} data-testid="dsa-attempt-form">
          <h3>Log Canonical {domainMode.toUpperCase()} Problem &amp; Attempt</h3>
          <p className="mvp-muted-note">
            Every submission appends a new historical attempt. Viewed-solution or hint-assisted attempts never count toward independent solve rate, and prior independent solves never revert.
          </p>
          <div className="mvp-form-grid" style={{ marginTop: '10px' }}>
            <label className="mvp-field">
              <span>Problem Title *</span>
              <input name="title" placeholder={domainMode === 'sql' ? 'e.g. Department Top Three Salaries' : 'e.g. Two Sum'} required />
            </label>
            <label className="mvp-field">
              <span>Platform</span>
              <select name="platform" defaultValue={domainMode === 'sql' ? 'LeetCode SQL' : 'LeetCode'}>
                {domainMode === 'sql' ? (
                  <>
                    <option value="LeetCode SQL">LeetCode SQL</option>
                    <option value="HackerRank SQL">HackerRank SQL</option>
                    <option value="DataLemur">DataLemur</option>
                    <option value="StrataScratch">StrataScratch</option>
                    <option value="SQLBolt">SQLBolt</option>
                    <option value="Custom">Custom</option>
                  </>
                ) : (
                  <>
                    <option value="LeetCode">LeetCode</option>
                    <option value="Codeforces">Codeforces</option>
                    <option value="HackerRank">HackerRank</option>
                    <option value="GFG">GeeksforGeeks</option>
                    <option value="TakeUForward">TakeUForward</option>
                    <option value="Custom">Custom</option>
                  </>
                )}
              </select>
            </label>
            <label className="mvp-field">
              <span>Platform ID</span>
              <input name="platformId" placeholder={domainMode === 'sql' ? 'e.g. LC-185' : 'e.g. LC-1'} />
            </label>
            <label className="mvp-field">
              <span>Problem URL</span>
              <input name="url" placeholder="https://..." />
            </label>
            <label className="mvp-field">
              <span>{domainMode === 'sql' ? 'SQL Topic Group' : 'Primary Pattern'}</span>
              <select
                name="primaryPattern"
                defaultValue={patternFilter !== 'all' ? patternFilter : activePatternList[0]}
              >
                {activePatternList.map((pat) => (
                  <option key={pat} value={pat}>{pat}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Technique (optional)</span>
              <input name="technique" placeholder={domainMode === 'sql' ? 'e.g. DENSE_RANK' : 'e.g. Opposite-ends two pointer'} />
            </label>
            <label className="mvp-field">
              <span>Secondary {domainMode === 'sql' ? 'Topics' : 'Patterns'} (comma-separated)</span>
              <input name="secondaryPatterns" placeholder={domainMode === 'sql' ? 'e.g. CTEs' : 'e.g. Two Pointers'} />
            </label>
            <label className="mvp-field">
              <span>Difficulty</span>
              <select name="difficulty" defaultValue="Medium">
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Language</span>
              <select name="language" defaultValue={domainMode === 'sql' ? 'SQL' : 'Python'}>
                {domainMode === 'sql' ? (
                  <option value="SQL">SQL</option>
                ) : (
                  <>
                    <option value="Python">Python</option>
                    <option value="C">C</option>
                    <option value="C++">C++</option>
                    <option value="Java">Java</option>
                  </>
                )}
              </select>
            </label>
            {domainMode === 'sql' && (
              <label className="mvp-field">
                <span>SQL Dialect</span>
                <select name="dialect" defaultValue="PostgreSQL">
                  {SQL_DIALECTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="mvp-field">
              <span>Solve Type *</span>
              <select name="solveType" defaultValue="independent">
                <option value="independent">Independent (no hints/solution)</option>
                <option value="hint_used">Hint used (assisted)</option>
                <option value="viewed_solution">Viewed solution (assisted — not independent)</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Runtime Percentile (if shown, 0–100)</span>
              <input name="runtimePercentile" type="number" min="0" max="100" step="0.1" placeholder="Optional" />
            </label>
            <label className="mvp-field">
              <span>Time Complexity</span>
              <input name="complexityTime" placeholder="e.g. O(n)" />
            </label>
            <label className="mvp-field">
              <span>Space Complexity</span>
              <input name="complexitySpace" placeholder="e.g. O(n)" />
            </label>
          </div>
          {domainMode === 'sql' && (
            <label className="mvp-field" style={{ marginTop: '8px' }}>
              <span>Opt-in SQL Query Text (stored locally only)</span>
              <textarea name="queryText" rows={2} placeholder="Optional SQL query..." />
            </label>
          )}
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Mistake Notes / Takeaways</span>
            <textarea name="mistakeNotes" rows={2} placeholder="Edge cases missed, NULL logic, invariant used..." />
          </label>
          <div className="mvp-action-row" style={{ marginTop: '10px' }}>
            <button type="submit" className="btn btn-primary btn-sm">Save Attempt</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAddForm(false)}>
              Cancel
            </button>
          </div>
        </form>
          )}
        </div>
      )}

      {/* PROBLEM DETAIL SLIDE-OVER DRAWER (Unit D) */}
      <SlideOverDrawer
        open={Boolean(selectedDetailProblem)}
        onClose={() => setSelectedProblemState(null)}
        title={selectedDetailProblem?.title || 'Problem Intelligence'}
        subtitle={
          selectedDetailProblem
            ? `${(selectedDetailProblem.domain || 'dsa').toUpperCase()} · ${selectedDetailProblem.primaryPattern}`
            : ''
        }
        width="560px"
        testId="problem-detail-drawer"
      >
        {selectedDetailProblem && (
          <ProblemDetailPanel
            problem={selectedDetailProblem}
            attempts={allAttempts}
            submissions={platformSubmissions}
            patternStats={patternReport.patterns.find(
              (p) => p.pattern === selectedDetailProblem.primaryPattern
            )}
            onClose={() => setSelectedProblemState(null)}
            onUpdateProblemMeta={(cid, metaPatch) => {
              mutateState?.((draft) => {
                const target = (draft.dsaProblems || []).find(
                  (p) => (p.canonicalProblemId || p.id) === cid
                );
                if (target) {
                  Object.assign(target, metaPatch);
                }
              });
              addToast?.('Updated problem notes & metrics ✓', 'success');
            }}
            onAppendAttempt={(prob, attPayload) => {
              mutateState?.((draft) => {
                logDsaAttemptInDraft(draft, {
                  domain: prob.domain || domainMode,
                  canonicalProblemId: prob.canonicalProblemId || prob.id,
                  problemId: prob.id,
                  title: prob.title,
                  url: prob.url || '',
                  primaryPattern: prob.primaryPattern,
                  technique: prob.technique || '',
                  dialect: prob.dialect || '',
                  language: prob.language || (domainMode === 'sql' ? 'SQL' : 'Python'),
                  ...attPayload
                });
              });
              addToast?.(`Logged independent solve confirmation for "${prob.title}" ✓`, 'success');
            }}
          />
        )}
      </SlideOverDrawer>

      {/* SUB-TAB 1: MIND MAP (DEFAULT) */}
      {subTab === 'mindmap' && (
        <DsaMindmapPanel
          mode={domainMode}
          dsaProblems={allProblems}
          onSelectProblem={(canonProb, fallbackProb) => {
            if (canonProb) {
              setSelectedProblemState({ canonicalId: canonProb.canonicalProblemId || canonProb.id });
            } else if (fallbackProb) {
              setSelectedProblemState({
                fallback: {
                  id: fallbackProb.id,
                  canonicalProblemId: fallbackProb.id,
                  domain: fallbackProb.domain || domainMode,
                  platform: fallbackProb.platform || (domainMode === 'sql' ? 'LeetCode SQL' : 'LeetCode'),
                  title: fallbackProb.title,
                  url: fallbackProb.link || '',
                  primaryPattern: fallbackProb.primaryPattern || activePatternList[0],
                  technique: fallbackProb.technique || '',
                  masteryState: 'not_started'
                }
              });
            }
          }}
          onLogProblemAttempt={(prob, patternName, solveType, extraMeta = {}) => {
            mutateState?.((draft) => {
              logDsaAttemptInDraft(draft, {
                domain: extraMeta.domain || domainMode,
                id: prob.id,
                canonicalProblemId: prob.id,
                platform: prob.platform || (prob.link?.includes('geeksforgeeks') ? 'GFG' : domainMode === 'sql' ? 'LeetCode SQL' : 'LeetCode'),
                platformId: prob.id,
                title: prob.title,
                url: prob.link || '',
                primaryPattern: patternName,
                topic: extraMeta.topic || '',
                technique: extraMeta.technique || '',
                dialect: extraMeta.dialect || '',
                language: domainMode === 'sql' ? 'SQL' : 'Python',
                solveType
              });
            });
            addToast?.(
              `Logged "${prob.title}" (${solveType === 'independent' ? 'Independent' : solveType}) in Mindmap ✓`,
              'success'
            );
          }}
        />
      )}

      {/* SUB-TAB 2: PROBLEMS */}
      {subTab === 'problems' && (
        <div className="card">
          <div className="card-header-row">
            <h3>Canonical {domainMode.toUpperCase()} Problems &amp; Attempt History ({filteredProblems.length})</h3>
            <div className="mvp-filters-row" style={{ marginTop: 0 }}>
              <input
                type="search"
                placeholder="Search problem title, alias, technique..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select value={patternFilter} onChange={(e) => setPatternFilter(e.target.value)}>
                <option value="all">All {activePatternList.length} {domainMode === 'sql' ? 'Topics' : 'Patterns'}</option>
                {activePatternList.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredProblems.length === 0 ? (
            <EmptyState
              title={`No matching ${domainMode.toUpperCase()} problems`}
              description="Log a problem attempt, sync Codeforces, or solve directly from the Mind Map."
            />
          ) : (
            <div className="mvp-stack" style={{ marginTop: '10px' }}>
              {filteredProblems.map((prob) => {
                const probAttempts = domainAttempts.filter(
                  (a) => a.canonicalProblemId === prob.canonicalProblemId || a.problemId === prob.id
                );
                const isExpanded = expandedProblemId === prob.id;
                return (
                  <div key={prob.id} className="mvp-checkpoint-card" data-testid={`dsa-problem-${prob.id}`}>
                    <div className="mvp-job-top">
                      <div>
                        <div className="mvp-job-title-row">
                          <strong>{prob.title}</strong>
                          <span className="mvp-badge mvp-badge-neutral">{prob.primaryPattern}</span>
                          <span className="mvp-badge mvp-badge-neutral">{prob.language || (domainMode === 'sql' ? 'SQL' : 'Python')}</span>
                          <span className="mvp-badge mvp-badge-neutral">{prob.difficulty}</span>
                          {prob.independentSolved ? (
                            <span className="mvp-badge mvp-badge-likely_eligible">Independent ✓</span>
                          ) : prob.platformAccepted ? (
                            <span className="mvp-badge mvp-badge-warn">Accepted (confirm indep.)</span>
                          ) : prob.attemptCount > 0 ? (
                            <span className="mvp-badge mvp-badge-warn">Assisted / Practising</span>
                          ) : (
                            <span className="mvp-badge mvp-badge-neutral">Not started</span>
                          )}
                        </div>
                        <div className="mvp-muted-note">
                          Attempts: <strong>{prob.attemptCount || 0}</strong> · Last:{' '}
                          {prob.lastAttemptAt || '—'} · Next Revision: {prob.nextRevisionDate || 'Unscheduled'}
                          {prob.runtimePercentile !== null && prob.runtimePercentile !== undefined
                            ? ` · Runtime: Beats ${prob.runtimePercentile}%`
                            : ''}
                          {prob.complexityTime ? ` · Time: ${prob.complexityTime}` : ''}
                        </div>
                      </div>

                      <div className="mvp-job-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() =>
                            setSelectedProblemState({ canonicalId: prob.canonicalProblemId || prob.id })
                          }
                          data-testid={`dsa-details-btn-${prob.id}`}
                        >
                          Submission Intel
                        </button>
                        {prob.url && (
                          <a className="btn btn-ghost btn-xs" href={prob.url} target="_blank" rel="noreferrer">
                            Open ↗
                          </a>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setExpandedProblemId(isExpanded ? null : prob.id)}
                          data-testid={`dsa-history-btn-${prob.id}`}
                        >
                          {isExpanded ? 'Hide Attempts' : `Re-solve & History (${probAttempts.length})`}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mvp-elig-box" style={{ marginTop: '8px' }}>
                        <form
                          className="mvp-inline-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const f = e.target;
                            mutateState?.((draft) => {
                              logDsaAttemptInDraft(draft, {
                                domain: prob.domain || domainMode,
                                canonicalProblemId: prob.canonicalProblemId,
                                problemId: prob.id,
                                title: prob.title,
                                primaryPattern: prob.primaryPattern,
                                language: f.language.value,
                                solveType: f.solveType.value,
                                complexityTime: f.complexityTime.value.trim(),
                                notes: f.notes.value.trim()
                              });
                            });
                            f.notes.value = '';
                            addToast?.(`Appended attempt for ${prob.title} ✓`, 'success');
                          }}
                        >
                          <select name="solveType" defaultValue="independent">
                            <option value="independent">Independent</option>
                            <option value="hint_used">Hint used</option>
                            <option value="viewed_solution">Viewed solution</option>
                          </select>
                          <select name="language" defaultValue={prob.language || (domainMode === 'sql' ? 'SQL' : 'Python')}>
                            {domainMode === 'sql' ? (
                              <option value="SQL">SQL</option>
                            ) : (
                              <>
                                <option value="Python">Python</option>
                                <option value="C">C</option>
                              </>
                            )}
                          </select>
                          <input name="complexityTime" placeholder="Time complexity" defaultValue={prob.complexityTime || ''} />
                          <input name="notes" placeholder="Attempt / mistake note" />
                          <button type="submit" className="btn btn-primary btn-xs">+ Append Attempt</button>
                        </form>
                        {prob.mistakeNotes && (
                          <div className="mvp-muted-note" style={{ marginTop: '6px' }}>
                            <strong>Notes:</strong> {prob.mistakeNotes}
                          </div>
                        )}
                        {probAttempts.length > 0 && (
                          <ul className="mvp-task-list" style={{ marginTop: '6px' }}>
                            {[...probAttempts].reverse().map((att) => (
                              <li key={att.id} style={{ fontSize: '12px' }}>
                                <strong>{att.date}</strong> ·{' '}
                                {att.solveType === 'independent'
                                  ? 'Independent'
                                  : att.solveType === 'viewed_solution'
                                    ? 'Viewed solution'
                                    : att.solveType === 'imported_unconfirmed'
                                      ? `Imported (${att.verdict || 'Accepted'})`
                                      : 'Hint used'}{' '}
                                ({att.language}){att.notes ? ` — ${att.notes}` : ''}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: PATTERN HEALTH */}
      {subTab === 'health' && (
        <div className="card" data-testid="dsa-pattern-map">
          <div className="card-header-row">
            <div>
              <h3>
                {domainMode === 'sql' ? '12-Topic SQL Health Map' : '14-Pattern Health Map'} (Transparent Thresholds)
              </h3>
              <p className="mvp-muted-note">
                <strong>Weak rule:</strong> marked Weak only when (&ge; 2 attempted problems AND independent solve rate &lt; {weakThresholdPct}%) OR (&ge; 2 overdue revisions). Viewed solution and unconfirmed imports never count as independent.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                <span>Weak threshold %:</span>
                <input
                  type="number"
                  min="10"
                  max="90"
                  value={weakThresholdPct}
                  onChange={(e) => {
                    const val = Math.max(10, Math.min(90, Number(e.target.value) || 50));
                    mutateState?.((draft) => {
                      if (!draft.userPreferences) draft.userPreferences = {};
                      if (domainMode === 'sql') draft.userPreferences.sqlWeakThresholdPct = val;
                      else draft.userPreferences.weakPatternThresholdPct = val;
                    });
                  }}
                  style={{ width: '64px' }}
                  data-testid="weak-threshold-input"
                />
              </label>
              {patternFilter !== 'all' && (
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => setPatternFilter('all')}>
                  Clear Pattern Filter ({patternFilter})
                </button>
              )}
            </div>
          </div>

          <div className="mvp-table-wrap" style={{ marginTop: '10px' }}>
            <table className="mvp-table">
              <thead>
                <tr>
                  <th>{domainMode === 'sql' ? 'SQL Topic' : 'Pattern'}</th>
                  <th>Tracked</th>
                  <th>Qs Solved</th>
                  <th>Independent</th>
                  <th>Assisted</th>
                  <th>Unsolved</th>
                  <th>Overdue Rev</th>
                  <th>Indep. Rate</th>
                  <th>Health &amp; Reason</th>
                  <th>Override</th>
                </tr>
              </thead>
              <tbody>
                {patternReport.patterns.map((st) => {
                  const active = patternFilter === st.pattern;
                  return (
                    <tr key={st.pattern} data-testid={`pattern-row-${st.pattern}`}>
                      <td>
                        <button
                          type="button"
                          className="mvp-link-btn"
                          style={{ fontWeight: active ? 700 : 600 }}
                          onClick={() => {
                            setPatternFilter(active ? 'all' : st.pattern);
                            setSubTab('problems');
                          }}
                        >
                          {st.pattern}
                        </button>
                      </td>
                      <td>{st.totalTracked}</td>
                      <td><strong>{st.solvedIndependently + st.solvedAssisted}/{st.totalTracked}</strong></td>
                      <td>{st.solvedIndependently}</td>
                      <td>{st.solvedAssisted}</td>
                      <td>{st.unsolved}</td>
                      <td>{st.overdueRevisions}</td>
                      <td>
                        {st.attemptedCount > 0
                          ? `${st.solvedIndependently}/${st.attemptedCount} (${st.independentPct}%)`
                          : '—'}
                      </td>
                      <td>
                        <span className={`mvp-badge mvp-badge-${HEALTH_BADGE_MAP[st.health] || 'neutral'}`}>
                          {st.health}
                        </span>
                        <div className="mvp-muted-note" style={{ fontSize: '11px', marginTop: '2px' }}>
                          {st.reason}
                        </div>
                      </td>
                      <td>
                        <select
                          aria-label={`Health override for ${st.pattern}`}
                          value={st.manualOverride || ''}
                          onChange={(e) => {
                            const val = e.target.value || null;
                            setPatternOverrides((prev) => ({ ...prev, [st.pattern]: val }));
                          }}
                        >
                          <option value="">Auto ({st.computedHealth})</option>
                          <option value="Weak">Weak</option>
                          <option value="Developing">Developing</option>
                          <option value="Strong">Strong</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: REVISION QUEUE */}
      {subTab === 'revision' && (
        <div className="card" data-testid="dsa-revision-queue">
          <div className="card-header-row">
            <div>
              <h3>Spaced Repetition Revision Queue ({revisionQueue.dueOrOverdue.length} due/overdue)</h3>
              <p className="mvp-muted-note">
                Editable default intervals: <strong>{revisionIntervals.join(', ')} days</strong> (scheduling defaults, not guaranteed mastery).
              </p>
            </div>
            <form onSubmit={handleSaveIntervals} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                aria-label="Revision intervals in days"
                value={intervalsDraft}
                onChange={(e) => setIntervalsDraft(e.target.value)}
                style={{ width: '130px' }}
                data-testid="revision-intervals-input"
              />
              <button type="submit" className="btn btn-ghost btn-xs">Save Intervals</button>
            </form>
          </div>

          {revisionQueue.dueOrOverdue.length === 0 ? (
            <div className="mvp-muted-note" style={{ marginTop: '8px' }}>
              No overdue or due-today revisions. Upcoming scheduled: {revisionQueue.upcoming.length}.
            </div>
          ) : (
            <div className="mvp-stack" style={{ marginTop: '10px' }}>
              {revisionQueue.dueOrOverdue.map((prob) => {
                const isOverdue = prob.nextRevisionDate < todayIso;
                return (
                  <div key={`rev-${prob.id}`} className="mvp-checkpoint-card">
                    <div className="mvp-job-top">
                      <div>
                        <strong>{prob.title}</strong> ({prob.primaryPattern}) ·{' '}
                        <span className={`mvp-badge mvp-badge-${isOverdue ? 'not_eligible' : 'warn'}`}>
                          {isOverdue ? `Overdue (${prob.nextRevisionDate})` : `Due Today (${prob.nextRevisionDate})`}
                        </span>
                      </div>
                      <div className="mvp-job-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          onClick={() => {
                            mutateState?.((draft) => {
                              completeRevisionInDraft(draft, prob.canonicalProblemId || prob.id, {
                                domain: prob.domain || domainMode,
                                solveType: 'independent',
                                notes: 'Revision completed independently'
                              });
                            });
                            addToast?.(`Revision completed independently for ${prob.title} ✓`, 'success');
                          }}
                        >
                          Solved Independently
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => {
                            mutateState?.((draft) => {
                              completeRevisionInDraft(draft, prob.canonicalProblemId || prob.id, {
                                domain: prob.domain || domainMode,
                                solveType: 'hint_used',
                                notes: 'Revision needed hint'
                              });
                            });
                            addToast?.(`Revision logged (Hint used) for ${prob.title}`, 'info');
                          }}
                        >
                          Needed Hint
                        </button>
                        <input
                          type="date"
                          value={rescheduleDates[prob.id] || ''}
                          onChange={(e) =>
                            setRescheduleDates((prev) => ({ ...prev, [prob.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => {
                            const targetDate = rescheduleDates[prob.id];
                            if (!targetDate) return;
                            mutateState?.((draft) => {
                              rescheduleRevisionInDraft(draft, prob.canonicalProblemId || prob.id, targetDate);
                            });
                            addToast?.(`Rescheduled ${prob.title} to ${targetDate}`, 'success');
                          }}
                        >
                          Reschedule
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 5: PLATFORM SYNC (Codeforces Official API, NeetCode GitHub Sync, User Export, Manual Fallback) */}
      {subTab === 'sync' && (
        <div className="mvp-stack" data-testid="dsa-platform-sync-panel">
          {/* Codeforces First-Class Official API Connector */}
          <div className="card" data-testid="codeforces-connector-card">
            <div className="card-header-row">
              <div>
                <h3 style={{ margin: 0 }}>Codeforces Official Public API Sync</h3>
                <p className="mvp-muted-note">
                  Uses official public endpoints (<code>user.info</code>, <code>user.status</code>, <code>user.rating</code>) with 1 req / 2s rate-limit protection. Never stores passwords or cookies.
                </p>
              </div>
              <span
                className={`mvp-badge mvp-badge-${
                  cfConn?.status === 'connected' ? 'likely_eligible' : cfConn?.status === 'error' ? 'not_eligible' : 'neutral'
                }`}
                data-testid="codeforces-status-badge"
              >
                {cfConn?.status === 'connected'
                  ? 'Connected and tested'
                  : cfConn?.status === 'error'
                    ? 'Error / retry'
                    : 'Not connected'}
              </span>
            </div>

            <form onSubmit={handleVerifyCodeforces} className="mvp-inline-form" style={{ marginTop: '10px' }}>
              <input
                value={cfHandleInput}
                onChange={(e) => setCfHandleInput(e.target.value)}
                placeholder="Enter Codeforces handle (e.g. tourist)"
                data-testid="codeforces-handle-input"
              />
              <button type="submit" className="btn btn-primary btn-xs" disabled={cfBusy} data-testid="codeforces-verify-btn">
                {cfBusy ? 'Checking...' : 'Verify Handle'}
              </button>
              {cfConn?.handle && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  disabled={cfBusy}
                  onClick={async () => {
                    setCfBusy(true);
                    const res = await syncCodeforcesAccount(cfConn.handle);
                    setCfBusy(false);
                    if (res.ok) {
                      let stats = { importedSubmissions: 0, skippedDuplicates: 0, newProblems: 0 };
                      mutateState?.((draft) => {
                        stats = importPlatformSubmissionsInDraft(draft, res.submissions, {
                          provider: 'codeforces',
                          handle: res.profile.handle
                        });
                        upsertPlatformConnectionInDraft(draft, {
                          id: 'conn-codeforces',
                          provider: 'codeforces',
                          status: 'connected',
                          lastAttemptAt: res.syncedAt,
                          lastSuccessAt: res.syncedAt,
                          lastError: ''
                        });
                      });
                      addToast?.(`Re-synced Codeforces (+${stats.importedSubmissions} new submissions) ✓`, 'success');
                    } else {
                      setCfError(res.error);
                    }
                  }}
                >
                  Sync Now
                </button>
              )}
            </form>

            {cfError && (
              <div className="mvp-banner mvp-banner-warn" style={{ marginTop: '8px' }}>
                {cfError}
              </div>
            )}

            {cfPendingProfile && (
              <div className="mvp-elig-box" style={{ marginTop: '10px' }} data-testid="codeforces-confirm-box">
                <strong>Confirm Codeforces Identity:</strong> {cfPendingProfile.handle} (
                {cfPendingProfile.displayName}) · Rating: {cfPendingProfile.rating ?? 'Unrated'} ({cfPendingProfile.rank}) ·{' '}
                <a href={cfPendingProfile.profileUrl} target="_blank" rel="noreferrer">Profile ↗</a>
                <div style={{ marginTop: '8px', display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    disabled={cfBusy}
                    onClick={handleConfirmAndSyncCodeforces}
                    data-testid="codeforces-confirm-sync-btn"
                  >
                    {cfBusy ? 'Importing Submissions...' : 'Confirm Identity & Import Submissions'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => setCfPendingProfile(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {cfConn?.lastSuccessAt && (
              <div className="mvp-muted-note" style={{ marginTop: '8px' }}>
                Connected handle: <strong>{cfConn.handle}</strong> · Last synced: {cfConn.lastSuccessAt.slice(0, 16).replace('T', ' ')} · Coverage: {(cfConn.dataCoverage || []).join(', ')}
              </div>
            )}
          </div>

          {/* NeetCode GitHub Sync Partial Connector */}
          <div className="card" data-testid="neetcode-github-connector-card">
            <div className="card-header-row">
              <div>
                <h3 style={{ margin: 0 }}>NeetCode (via Your Public GitHub Sync Repo)</h3>
                <p className="mvp-muted-note">
                  Reads your public NeetCode GitHub Sync repository (e.g. <code>asg-7/neetcode-submissions</code>) via GitHub REST API. Never scrapes neetcode.io.
                </p>
              </div>
              <span className="mvp-badge mvp-badge-warn" data-testid="neetcode-status-badge">
                Partially supported — via your GitHub repo
              </span>
            </div>
            <form onSubmit={handleSyncNeetcodeRepo} className="mvp-inline-form" style={{ marginTop: '10px' }}>
              <input
                value={ncRepoInput}
                onChange={(e) => setNcRepoInput(e.target.value)}
                placeholder="owner/repo (e.g. asg-7/neetcode-submissions)"
                data-testid="neetcode-repo-input"
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                <input
                  type="checkbox"
                  checked={ncAcceptedOnly}
                  onChange={(e) => setNcAcceptedOnly(e.target.checked)}
                />
                <span>Repo is configured for Accepted solutions only</span>
              </label>
              <button type="submit" className="btn btn-primary btn-xs" disabled={ncBusy} data-testid="neetcode-sync-btn">
                {ncBusy ? 'Syncing...' : 'Sync GitHub Repo'}
              </button>
            </form>
            {ncConn?.lastError && (
              <div className="mvp-muted-note" style={{ marginTop: '6px', color: 'var(--amber)' }}>
                {ncConn.lastError}
              </div>
            )}
          </div>

          {/* LeetCode & HackerRank Honest Capability + User-Export Import + Quick Paste */}
          <div className="card">
            <div className="card-header-row">
              <div>
                <h3 style={{ margin: 0 }}>LeetCode, HackerRank &amp; Manual / Export Import</h3>
                <p className="mvp-muted-note">
                  <strong>Honest Integration Policy:</strong> LeetCode Terms prohibit scraping/crawling and HackerRank&apos;s documented APIs target Work/team administration rather than personal practice history. Use profile shortcuts, CSV/JSON export import, or quick-paste below.
                </p>
              </div>
              <span className="mvp-badge mvp-badge-unclear">Not supported by official API — manual import available</span>
            </div>

            <form onSubmit={handleSaveProfiles} className="mvp-form-grid" style={{ marginTop: '10px' }}>
              <label className="mvp-field">
                <span>LeetCode Username (Shortcut only — NOT live sync)</span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    value={lcHandle}
                    onChange={(e) => setLcHandle(e.target.value)}
                    placeholder="e.g. your_lc_handle"
                    data-testid="dsa-leetcode-handle"
                  />
                  {lcHandle.trim() && (
                    <a
                      className="btn btn-ghost btn-xs"
                      href={`https://leetcode.com/u/${encodeURIComponent(lcHandle.trim())}/`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open ↗
                    </a>
                  )}
                </div>
              </label>
              <label className="mvp-field">
                <span>HackerRank Username (Shortcut only — NOT live sync)</span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    value={hrHandle}
                    onChange={(e) => setHrHandle(e.target.value)}
                    placeholder="e.g. your_hr_handle"
                    data-testid="dsa-hackerrank-handle"
                  />
                  {hrHandle.trim() && (
                    <a
                      className="btn btn-ghost btn-xs"
                      href={`https://www.hackerrank.com/profile/${encodeURIComponent(hrHandle.trim())}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open ↗
                    </a>
                  )}
                </div>
              </label>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button type="submit" className="btn btn-ghost btn-sm" data-testid="save-dsa-profiles-btn">
                  Save Profile Shortcuts
                </button>
              </div>
            </form>

            {/* CSV / JSON User Export Import with Preview */}
            <div className="mvp-elig-box" style={{ marginTop: '12px' }}>
              <strong>Import User-Supplied Activity (CSV or JSON with Preview)</strong>
              <p className="mvp-muted-note" style={{ marginTop: '2px' }}>
                Paste CSV (<code>title,verdict,language,runtimeMs,runtimePercentile,url,date</code>) or JSON array of submissions.
              </p>
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                <select value={exportProvider} onChange={(e) => setExportProvider(e.target.value)}>
                  <option value="leetcode">LeetCode</option>
                  <option value="hackerrank">HackerRank</option>
                  <option value="gfg">GeeksforGeeks</option>
                  <option value="codechef">CodeChef</option>
                </select>
                <button type="button" className="btn btn-ghost btn-xs" onClick={handlePreviewUserExport} data-testid="preview-export-import-btn">
                  Preview Import
                </button>
                {exportPreview && (
                  <button type="button" className="btn btn-primary btn-xs" onClick={handleConfirmUserExport} data-testid="confirm-export-import-btn">
                    Confirm Import ({exportPreview.rows.length - exportPreview.dupCount} new, {exportPreview.dupCount} duplicates skipped)
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                style={{ width: '100%', marginTop: '6px' }}
                value={exportRawText}
                onChange={(e) => setExportRawText(e.target.value)}
                placeholder={'Two Sum,Accepted,Python,42,88.5,https://leetcode.com/problems/two-sum/,2026-12-05'}
                data-testid="export-import-textarea"
              />
            </div>

            {/* Quick-Paste Solved Problem Titles / URLs */}
            {!showAddForm && renderBatchPasteForm()}
          </div>

          {/* Full Provider Capability Matrix */}
          <div className="card">
            <h3 style={{ margin: '0 0 8px 0' }}>Coding &amp; SQL Platform Capability Matrix</h3>
            <div className="mvp-table-wrap">
              <table className="mvp-table">
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Tier</th>
                    <th>Status</th>
                    <th>Coverage &amp; Percentiles</th>
                    <th>Rate Limit / Terms</th>
                  </tr>
                </thead>
                <tbody>
                  {PLATFORM_CONNECTOR_REGISTRY.map((reg) => {
                    const live = platformConnections.find((c) => c.provider === reg.id);
                    const status = live?.status || reg.defaultStatus;
                    return (
                      <tr key={reg.id} data-testid={`provider-card-${reg.id}`}>
                        <td><strong>{reg.name}</strong></td>
                        <td>{reg.supportTier}</td>
                        <td>
                          <span className={`mvp-badge mvp-badge-${status === 'connected' ? 'likely_eligible' : status === 'partial' ? 'warn' : status === 'error' ? 'not_eligible' : 'neutral'}`}>
                            {status}
                          </span>
                        </td>
                        <td style={{ fontSize: '12px' }}>
                          {reg.historyCoverage} · Percentiles: {reg.percentileAvailable ? 'Only if supplied by user/source' : 'Not supplied by API'}
                        </td>
                        <td style={{ fontSize: '12px' }}>{reg.rateLimitPolicy}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
