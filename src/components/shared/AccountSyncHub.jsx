import { useMemo, useState } from 'react';
import {
  importLinkedInApplicationsInDraft,
  importPlatformSubmissionsInDraft,
  parseLinkedInApplicationsCsv,
  parseUserExportSubmissions,
  syncCodeforcesAccount,
  syncNeetcodeGithubRepo,
  upsertPlatformConnectionInDraft,
  verifyCodeforcesHandle
} from '../../domain/platformConnectors';
import { DSA_PATTERNS, SQL_TOPICS } from '../../domain/learningAndDsa';
import { findDuplicateMatch } from '../../domain/jobDeduplication';
import { parseJobAlertEmailText } from '../../integrations/sources/emailAlerts';
import { fetchGithubReposForUser, mergeGithubReposInDraft } from '../../domain/projectsAndCredentials';

export default function AccountSyncHub({ state, mutateState, addToast, onNavigate }) {
  const platformConnections = useMemo(() => state?.platformConnections || [], [state?.platformConnections]);
  const reviewQueue = useMemo(
    () => state?.userPreferences?.syncReviewQueue || [],
    [state?.userPreferences?.syncReviewQueue]
  );

  // Codeforces state
  const cfConn = platformConnections.find((c) => c.provider === 'codeforces');
  const [cfHandle, setCfHandle] = useState(
    () => cfConn?.handle || state?.userPreferences?.dsaProfiles?.codeforces || ''
  );
  const [cfPending, setCfPending] = useState(null);
  const [cfBusy, setCfBusy] = useState(false);

  // LeetCode GitHub Sync (LeetSync / LeetHub) & NeetCode Repo state
  const lhConn = platformConnections.find((c) => c.provider === 'leethub_github_sync');
  const ncConn = platformConnections.find((c) => c.provider === 'neetcode_github_sync');
  const [lhRepo, setLhRepo] = useState(() => lhConn?.handle || '');
  const [lhAcceptedOnly, setLhAcceptedOnly] = useState(true);
  const [lhBusy, setLhBusy] = useState(false);
  const [ncRepo, setNcRepo] = useState(() => ncConn?.handle || 'asg-7/neetcode-submissions');
  const [ncAcceptedOnly, setNcAcceptedOnly] = useState(true);
  const [ncBusy, setNcBusy] = useState(false);

  // Bulk Submission Export (LeetCode / HackerRank GDPR JSON, CSV, or URLs)
  const [exportProvider, setExportProvider] = useState('leetcode');
  const [exportText, setExportText] = useState('');
  const [exportPreview, setExportPreview] = useState(null);

  // LinkedIn Export CSV
  const [liCsvText, setLiCsvText] = useState('');
  const [liPreview, setLiPreview] = useState(null);

  // Naukri / Alert Email Paste
  const [naukriAlertText, setNaukriAlertText] = useState('');

  // Sync All state
  const [syncAllBusy, setSyncAllBusy] = useState(false);

  const handleSyncGithubSolutionRepo = async ({ providerId, repo, acceptedOnly, setBusy }) => {
    setBusy(true);
    const prev = platformConnections.find((c) => c.provider === providerId);
    const res = await syncNeetcodeGithubRepo(repo, {
      providerId,
      etag: prev?.lastSubmissionCursor || null,
      userConfirmedAcceptedOnly: acceptedOnly
    });
    setBusy(false);

    if (!res.ok) {
      mutateState?.((draft) => {
        upsertPlatformConnectionInDraft(draft, {
          id: `conn-${providerId}`,
          provider: providerId,
          connectionMode: 'public_handle',
          status: res.rateLimited ? 'stale' : 'error',
          handle: repo.trim(),
          lastAttemptAt: new Date().toISOString(),
          lastError: res.error
        });
      });
      addToast?.(res.error, 'warning');
      return;
    }

    if (res.notModified) {
      addToast?.(`${repo} unchanged since last check (ETag 304) ✓`, 'info');
      return;
    }

    let stats = { importedSubmissions: 0, skippedDuplicates: 0, newProblems: 0 };
    mutateState?.((draft) => {
      stats = importPlatformSubmissionsInDraft(draft, res.submissions, {
        provider: providerId,
        handle: res.repo
      });
      upsertPlatformConnectionInDraft(draft, {
        id: `conn-${providerId}`,
        provider: providerId,
        connectionMode: 'public_handle',
        status: 'partial',
        handle: res.repo,
        displayName: res.repo,
        lastAttemptAt: res.syncedAt,
        lastSuccessAt: res.syncedAt,
        lastSubmissionCursor: res.etag || null,
        dataCoverage: ['GitHub pushed solutions only'],
        lastError: res.submissions.length === 0 ? '0 solution files found in repository.' : ''
      });
    });
    addToast?.(
      `Synced ${res.repo}: +${stats.importedSubmissions} files, +${stats.newProblems} problems (${stats.skippedDuplicates} duplicates skipped) ✓`,
      'success'
    );
  };

  const handleSyncAllSupported = async () => {
    setSyncAllBusy(true);
    let summary = [];
    try {
      if (cfConn?.handle) {
        const res = await syncCodeforcesAccount(cfConn.handle);
        if (res.ok) {
          let stats = { importedSubmissions: 0, newProblems: 0 };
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
          summary.push(`CF: +${stats.newProblems} Qs`);
        }
      }
      if (lhRepo.trim()) {
        await handleSyncGithubSolutionRepo({
          providerId: 'leethub_github_sync',
          repo: lhRepo.trim(),
          acceptedOnly: lhAcceptedOnly,
          setBusy: setLhBusy
        });
        summary.push('LeetSync repo checked');
      }
      if (ncRepo.trim()) {
        await handleSyncGithubSolutionRepo({
          providerId: 'neetcode_github_sync',
          repo: ncRepo.trim(),
          acceptedOnly: ncAcceptedOnly,
          setBusy: setNcBusy
        });
        summary.push('NeetCode repo checked');
      }
      const ghRes = await fetchGithubReposForUser('asg-7');
      if (ghRes.ok && !ghRes.notModified) {
        mutateState?.((draft) => {
          mergeGithubReposInDraft(draft, ghRes.repos, { nowIso: ghRes.syncedAt });
        });
        summary.push(`GitHub asg-7: ${ghRes.repos.length} repos`);
      }
      addToast?.(
        summary.length > 0 ? `Sync All complete: ${summary.join(' · ')} ✓` : 'Connect Codeforces or a GitHub repo below to run automated sync.',
        summary.length > 0 ? 'success' : 'info'
      );
    } finally {
      setSyncAllBusy(false);
    }
  };

  const handlePreviewSubExport = () => {
    const res = parseUserExportSubmissions(exportText, exportProvider);
    if (!res.ok) {
      addToast?.(res.error, 'warning');
      setExportPreview(null);
      return;
    }
    const existingIds = new Set((state?.platformSubmissions || []).map((s) => s.id));
    const dupCount = res.rows.filter((r) => existingIds.has(r.submission.id)).length;
    setExportPreview({ rows: res.rows, dupCount });
  };

  const handleCommitSubExport = () => {
    if (!exportPreview) return;
    let stats = { importedSubmissions: 0, skippedDuplicates: 0, newProblems: 0 };
    mutateState?.((draft) => {
      stats = importPlatformSubmissionsInDraft(draft, exportPreview.rows, {
        provider: exportProvider,
        handle: 'user_export'
      });
      upsertPlatformConnectionInDraft(draft, {
        id: `conn-${exportProvider}`,
        provider: exportProvider,
        connectionMode: 'user_export',
        status: 'partial',
        handle: 'export_import',
        lastAttemptAt: new Date().toISOString(),
        lastSuccessAt: new Date().toISOString(),
        lastError: ''
      });
    });
    setExportPreview(null);
    setExportText('');
    addToast?.(
      `Imported ${stats.importedSubmissions} ${exportProvider} submission(s), +${stats.newProblems} problem(s) (${stats.skippedDuplicates} duplicates skipped) ✓`,
      'success'
    );
  };

  const handlePreviewLinkedInCsv = (raw) => {
    const res = parseLinkedInApplicationsCsv(raw);
    if (!res.ok) {
      addToast?.(res.error, 'warning');
      setLiPreview(null);
      return;
    }
    setLiPreview(res.rows);
  };

  const handleCommitLinkedInCsv = () => {
    if (!liPreview || liPreview.length === 0) return;
    let stats = { added: 0, skippedDuplicates: 0 };
    mutateState?.((draft) => {
      stats = importLinkedInApplicationsInDraft(draft, liPreview);
    });
    setLiPreview(null);
    setLiCsvText('');
    addToast?.(
      `Imported ${stats.added} LinkedIn application(s) (${stats.skippedDuplicates} duplicates skipped) ✓`,
      'success'
    );
  };

  const handleIngestNaukriAlerts = (e) => {
    e.preventDefault();
    const res = parseJobAlertEmailText(naukriAlertText, {
      provider: 'naukri',
      settings: state?.settings
    });
    if (!res.ok) {
      addToast?.(res.error || 'Could not parse Naukri alert text.', 'warning');
      return;
    }
    let added = 0;
    let linked = 0;
    mutateState?.((draft) => {
      for (const job of res.jobs) {
        const match = findDuplicateMatch(job, draft.jobs || []);
        if (match && !match.uncertain) {
          match.match.sources = [...(match.match.sources || []), ...(job.sources || [])];
          linked += 1;
        } else {
          draft.jobs.unshift(job);
          added += 1;
        }
      }
    });
    setNaukriAlertText('');
    addToast?.(`Ingested ${added} Naukri lead(s), ${linked} duplicate(s) linked ✓`, 'success');
  };

  return (
    <div className="card" data-testid="settings-accounts-hub">
      <div className="card-header-row">
        <div>
          <h2>Accounts &amp; Integrations Hub</h2>
          <p className="mvp-muted-note">
            Central place to pull coding solves and job applications automatically or via bulk account export — zero passwords, zero session cookies, and zero 1-by-1 manual logging by default.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleSyncAllSupported}
          disabled={syncAllBusy}
          data-testid="sync-all-supported-btn"
        >
          {syncAllBusy ? 'Syncing Accounts...' : 'Sync All Supported'}
        </button>
      </div>

      {/* CODING & SQL ACCOUNTS */}
      <div className="mvp-grid-2" style={{ marginTop: '14px' }}>
        {/* CODEFORCES */}
        <div className="mvp-checkpoint-card">
          <div className="card-header-row">
            <strong>Codeforces (Official Public API)</strong>
            <span className={`mvp-badge mvp-badge-${cfConn?.status === 'connected' ? 'likely_eligible' : 'neutral'}`}>
              {cfConn?.status === 'connected' ? `Synced (${cfConn.handle})` : 'Not connected'}
            </span>
          </div>
          <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
            Automatically imports public submissions, runtime/memory, and rating history.
          </p>
          <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
            <input
              value={cfHandle}
              onChange={(e) => setCfHandle(e.target.value)}
              placeholder="Handle (e.g. tourist)"
              style={{ flex: 1, minWidth: '140px' }}
              data-testid="hub-cf-handle-input"
            />
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={cfBusy}
              onClick={async () => {
                setCfBusy(true);
                const res = await verifyCodeforcesHandle(cfHandle);
                setCfBusy(false);
                if (!res.ok) addToast?.(res.error, 'warning');
                else setCfPending(res.profile);
              }}
            >
              {cfBusy ? 'Checking...' : 'Verify Handle'}
            </button>
          </div>
          {cfPending && (
            <div className="mvp-elig-box" style={{ marginTop: '8px' }}>
              <div><strong>Confirm:</strong> {cfPending.handle} ({cfPending.rank})</div>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                style={{ marginTop: '6px' }}
                disabled={cfBusy}
                onClick={async () => {
                  setCfBusy(true);
                  const syncRes = await syncCodeforcesAccount(cfPending.handle);
                  setCfBusy(false);
                  if (!syncRes.ok) {
                    addToast?.(syncRes.error, 'warning');
                    return;
                  }
                  let stats = { importedSubmissions: 0, newProblems: 0 };
                  mutateState?.((draft) => {
                    stats = importPlatformSubmissionsInDraft(draft, syncRes.submissions, {
                      provider: 'codeforces',
                      handle: syncRes.profile.handle
                    });
                    upsertPlatformConnectionInDraft(draft, {
                      id: 'conn-codeforces',
                      provider: 'codeforces',
                      status: 'connected',
                      handle: syncRes.profile.handle,
                      lastAttemptAt: syncRes.syncedAt,
                      lastSuccessAt: syncRes.syncedAt
                    });
                  });
                  setCfPending(null);
                  addToast?.(`Codeforces synced: +${stats.importedSubmissions} submissions, +${stats.newProblems} new Qs ✓`, 'success');
                }}
              >
                Import Submissions
              </button>
            </div>
          )}
        </div>

        {/* LEETCODE VIA LEETSYNC / LEETHUB & NEETCODE GITHUB */}
        <div className="mvp-checkpoint-card">
          <div className="card-header-row">
            <strong>LeetCode &amp; NeetCode (GitHub Solution Sync)</strong>
            <span className="mvp-badge mvp-badge-warn">Pushed repo files only</span>
          </div>
          <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
            Syncs solved problems pushed by <strong>LeetSync / LeetHub</strong> or <strong>NeetCode</strong> to GitHub. Never claims full private history unless exported.
          </p>
          <div className="mvp-form-stack" style={{ marginTop: '8px' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <input
                value={lhRepo}
                onChange={(e) => setLhRepo(e.target.value)}
                placeholder="LeetSync/LeetHub repo (owner/repo)"
                style={{ flex: 1, minWidth: '160px' }}
                data-testid="hub-leethub-repo-input"
              />
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                disabled={lhBusy}
                onClick={() =>
                  handleSyncGithubSolutionRepo({
                    providerId: 'leethub_github_sync',
                    repo: lhRepo,
                    acceptedOnly: lhAcceptedOnly,
                    setBusy: setLhBusy
                  })
                }
                data-testid="hub-leethub-sync-btn"
              >
                {lhBusy ? 'Syncing...' : 'Sync LeetHub'}
              </button>
            </div>
            <label style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '12px' }}>
              <input type="checkbox" checked={lhAcceptedOnly} onChange={(e) => setLhAcceptedOnly(e.target.checked)} />
              <span>Repo contains Accepted solutions only</span>
            </label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <input
                value={ncRepo}
                onChange={(e) => setNcRepo(e.target.value)}
                placeholder="asg-7/neetcode-submissions"
                style={{ flex: 1, minWidth: '160px' }}
              />
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                disabled={ncBusy}
                onClick={() =>
                  handleSyncGithubSolutionRepo({
                    providerId: 'neetcode_github_sync',
                    repo: ncRepo,
                    acceptedOnly: ncAcceptedOnly,
                    setBusy: setNcBusy
                  })
                }
              >
                {ncBusy ? 'Syncing...' : 'Sync NeetCode'}
              </button>
            </div>
            <label style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '12px' }}>
              <input type="checkbox" checked={ncAcceptedOnly} onChange={(e) => setNcAcceptedOnly(e.target.checked)} />
              <span>NeetCode repo is Accepted-only</span>
            </label>
          </div>
        </div>
      </div>

      {/* ONE-TAP PLATFORM SHORTCUTS — opens the platform; does not claim account-data sync */}
      <div className="mvp-checkpoint-card" style={{ marginTop: '12px' }} data-testid="hub-practice-platform-shortcuts">
        <div className="card-header-row">
          <strong>Open Practice Platforms</strong>
          <span className="mvp-badge mvp-badge-neutral">One tap</span>
        </div>
        <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
          Open your coding platform directly. This is a quick link only; submissions and solve counts are not imported by opening the site.
        </p>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
          <a
            className="btn btn-ghost btn-xs"
            href="https://leetcode.com/"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="hub-open-leetcode-btn"
          >
            Open LeetCode ↗
          </a>
          <a
            className="btn btn-ghost btn-xs"
            href="https://www.geeksforgeeks.org/"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="hub-open-gfg-btn"
          >
            Open GeeksforGeeks ↗
          </a>
        </div>
      </div>

      {/* BULK SUBMISSION EXPORT (HACKERRANK / LEETCODE GDPR JSON / CSV / URL LIST) */}
      <div className="mvp-elig-box" style={{ marginTop: '12px' }}>
        <div className="card-header-row">
          <div>
            <strong>Bulk Coding Export Import (LeetCode / HackerRank / GFG / CodeChef)</strong>
            <div className="mvp-muted-note">
              Upload or paste account GDPR JSON exports (e.g. HackerRank data download), CSV rows, or bulk problem URLs to reconcile into DSA &amp; SQL Mind Maps without manual 1-by-1 typing.
            </div>
          </div>
          <label className="btn btn-ghost btn-xs" style={{ cursor: 'pointer' }}>
            Upload Export (.json/.csv)
            <input
              type="file"
              accept=".json,.csv,.txt"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const reader = new FileReader();
                reader.onload = (ev) => setExportText(String(ev.target?.result || ''));
                reader.readAsText(f);
                e.target.value = '';
              }}
              data-testid="hub-sub-export-file"
            />
          </label>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px', alignItems: 'center' }}>
          <select value={exportProvider} onChange={(e) => setExportProvider(e.target.value)} data-testid="hub-export-provider">
            <option value="leetcode">LeetCode</option>
            <option value="hackerrank">HackerRank (Official API enterprise-only · Export/Bulk)</option>
            <option value="gfg">GeeksforGeeks</option>
            <option value="codechef">CodeChef</option>
          </select>
          <button type="button" className="btn btn-ghost btn-xs" onClick={handlePreviewSubExport} data-testid="hub-preview-sub-export-btn">
            Preview Reconcile
          </button>
          {exportPreview && (
            <button type="button" className="btn btn-primary btn-xs" onClick={handleCommitSubExport} data-testid="hub-commit-sub-export-btn">
              Import {exportPreview.rows.length - exportPreview.dupCount} New ({exportPreview.dupCount} dupes skipped)
            </button>
          )}
        </div>
        <textarea
          rows={2}
          style={{ width: '100%', marginTop: '8px' }}
          value={exportText}
          onChange={(e) => setExportText(e.target.value)}
          placeholder={'Paste HackerRank/LeetCode JSON export, CSV (title,verdict,language,...), or 1 problem URL per line...'}
          data-testid="hub-sub-export-textarea"
        />
      </div>

      {/* JOB ACCOUNTS: LINKEDIN CSV + NAUKRI ALERTS */}
      <div className="mvp-grid-2" style={{ marginTop: '12px' }}>
        <div className="mvp-checkpoint-card">
          <div className="card-header-row">
            <strong>LinkedIn Data Export CSV</strong>
            <span className="mvp-badge mvp-badge-neutral">Applications &amp; Saved</span>
          </div>
          <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
            Upload LinkedIn&apos;s <code>Job Applications.csv</code> or <code>Saved Jobs.csv</code> to import your full application history without scraping.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px', alignItems: 'center' }}>
            <label className="btn btn-ghost btn-xs" style={{ cursor: 'pointer' }}>
              Upload LinkedIn CSV
              <input
                type="file"
                accept=".csv,text/csv"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = (ev) => {
                    const txt = String(ev.target?.result || '');
                    setLiCsvText(txt);
                    handlePreviewLinkedInCsv(txt);
                  };
                  r.readAsText(f);
                  e.target.value = '';
                }}
                data-testid="hub-linkedin-csv-file"
              />
            </label>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => handlePreviewLinkedInCsv(liCsvText)}>
              Preview CSV
            </button>
            {liPreview && (
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={handleCommitLinkedInCsv}
                data-testid="hub-linkedin-csv-import-btn"
              >
                Import {liPreview.length} LinkedIn Row(s)
              </button>
            )}
          </div>
          <textarea
            rows={2}
            style={{ width: '100%', marginTop: '6px' }}
            value={liCsvText}
            onChange={(e) => setLiCsvText(e.target.value)}
            placeholder={'Application Date,Company Name,Job Title,Job Url\n2026-12-01,Razorpay,Backend Engineer,https://...'}
            data-testid="hub-linkedin-csv-textarea"
          />
        </div>

        <form className="mvp-checkpoint-card" onSubmit={handleIngestNaukriAlerts}>
          <div className="card-header-row">
            <strong>Naukri &amp; Job-Alert Email Ingest</strong>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate?.('connections')}>
              ATS Health →
            </button>
          </div>
          <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
            Paste Naukri / Instahyre / Wellfound alert or confirmation text blocks separated by a blank line.
          </p>
          <textarea
            rows={2}
            style={{ width: '100%', marginTop: '8px' }}
            value={naukriAlertText}
            onChange={(e) => setNaukriAlertText(e.target.value)}
            placeholder={'Junior Data Analyst at Acme - Bengaluru · 8 LPA\nhttps://www.naukri.com/job-listings-...'}
          />
          <button type="submit" className="btn btn-ghost btn-xs" style={{ marginTop: '6px' }}>
            Parse &amp; Reconcile Naukri Leads
          </button>
        </form>
      </div>

      {/* UNCERTAIN MATCH REVIEW QUEUE */}
      {reviewQueue.length > 0 && (
        <div className="mvp-elig-box" style={{ marginTop: '12px' }} data-testid="sync-review-queue">
          <strong>Uncertain Sync Match Review Queue ({reviewQueue.length})</strong>
          <p className="mvp-muted-note">
            These synced submissions could not match a curated NeetCode/SQL entry automatically. Confirm their pattern/topic or dismiss.
          </p>
          <ul className="mvp-task-list" style={{ marginTop: '8px' }}>
            {reviewQueue.slice(0, 6).map((item) => {
              const options = item.domain === 'sql' ? SQL_TOPICS : DSA_PATTERNS;
              return (
                <li key={item.id} className="mvp-action-row">
                  <div>
                    <strong>{item.title}</strong> ({item.provider}) — mapped provisionally to <em>{item.suggestedPattern}</em>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <select
                      aria-label={`Assign pattern for ${item.title}`}
                      defaultValue={item.suggestedPattern}
                      onChange={(e) => {
                        const pat = e.target.value;
                        mutateState?.((draft) => {
                          const prob = (draft.dsaProblems || []).find((p) => p.id === item.problemId);
                          if (prob) prob.primaryPattern = pat;
                          draft.userPreferences.syncReviewQueue = (draft.userPreferences.syncReviewQueue || []).filter(
                            (q) => q.id !== item.id
                          );
                        });
                        addToast?.(`Assigned "${item.title}" to ${pat} ✓`, 'success');
                      }}
                    >
                      {options.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        mutateState?.((draft) => {
                          draft.userPreferences.syncReviewQueue = (draft.userPreferences.syncReviewQueue || []).filter(
                            (q) => q.id !== item.id
                          );
                        })
                      }
                    >
                      Dismiss
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
