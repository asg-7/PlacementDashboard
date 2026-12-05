import { useMemo, useState } from 'react';
import { evaluateProblemIntelligence } from '../../domain/learningAndDsa';

function formatMemory(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return 'Not supplied by this platform';
  const mb = Number(bytes) / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

function formatRuntime(ms) {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return 'Not supplied by this platform';
  return `${ms} ms`;
}

function formatPercentile(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) {
    return 'Not supplied by this platform';
  }
  return `Beats ${val}% (platform-reported)`;
}

export default function ProblemDetailPanel({
  problem,
  attempts = [],
  submissions = [],
  patternStats = null,
  onClose,
  onAppendAttempt,
  onUpdateProblemMeta
}) {
  const [notesDraft, setNotesDraft] = useState(problem?.mistakeNotes || '');
  const [rtPctDraft, setRtPctDraft] = useState(
    problem?.runtimePercentile !== null && problem?.runtimePercentile !== undefined
      ? String(problem.runtimePercentile)
      : ''
  );
  const [memPctDraft, setMemPctDraft] = useState(
    problem?.memoryPercentile !== null && problem?.memoryPercentile !== undefined
      ? String(problem.memoryPercentile)
      : ''
  );
  const [queryTextDraft, setQueryTextDraft] = useState(problem?.queryText || '');

  const probAttempts = useMemo(
    () =>
      (attempts || []).filter(
        (a) => a.canonicalProblemId === problem?.canonicalProblemId || a.problemId === problem?.id
      ),
    [attempts, problem]
  );

  const probSubmissions = useMemo(
    () =>
      (submissions || []).filter(
        (s) =>
          s.canonicalProblemId === problem?.canonicalProblemId ||
          s.canonicalProblemId === problem?.id
      ),
    [submissions, problem]
  );

  const recommendations = useMemo(
    () => evaluateProblemIntelligence(problem, attempts, patternStats),
    [problem, attempts, patternStats]
  );

  if (!problem) return null;

  const solvedLabel = problem.independentSolved
    ? 'Independently Mastered (user-confirmed)'
    : problem.platformAccepted
      ? 'Accepted (platform) — independence unconfirmed'
      : probAttempts.length > 0
        ? 'Attempted / Assisted'
        : 'Unsolved';

  const platformEntries = Object.entries(problem.platformUrls || {});
  if (problem.url && !platformEntries.some(([, u]) => u === problem.url)) {
    platformEntries.unshift([problem.platform || 'Primary', problem.url]);
  }

  return (
    <div className="card" style={{ borderColor: 'var(--electric)' }} data-testid="problem-detail-panel">
      <div className="card-header-row">
        <div>
          <div className="mvp-job-title-row">
            <h3 style={{ margin: 0 }}>{problem.title}</h3>
            <span className="mvp-badge mvp-badge-neutral">{(problem.domain || 'dsa').toUpperCase()}</span>
            <span className="mvp-badge mvp-badge-neutral">{problem.primaryPattern}</span>
            {problem.technique && <span className="mvp-badge mvp-badge-neutral">{problem.technique}</span>}
            {problem.dialect && <span className="mvp-badge mvp-badge-neutral">{problem.dialect}</span>}
            <span className="mvp-badge mvp-badge-neutral">{problem.difficulty || 'Medium'}</span>
            <span
              className={`mvp-badge mvp-badge-${
                problem.independentSolved ? 'likely_eligible' : problem.platformAccepted ? 'warn' : 'neutral'
              }`}
            >
              {solvedLabel}
            </span>
          </div>
          <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
            Canonical ID: <code>{problem.canonicalProblemId || problem.id}</code>
            {problem.platformId ? ` · Platform ID: ${problem.platformId}` : ''}
            {problem.lastSyncedAt ? ` · Last Synced: ${problem.lastSyncedAt.slice(0, 16).replace('T', ' ')}` : ''}
            {problem.dataSource ? ` · Source: ${problem.dataSource}` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {platformEntries.map(([plat, url]) => (
            <a key={`${plat}-${url}`} className="btn btn-ghost btn-xs" href={url} target="_blank" rel="noreferrer">
              {plat} ↗
            </a>
          ))}
          {onClose && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>

      {/* Runtime / Memory / Percentile Metrics (honest null handling) */}
      <div className="mvp-stat-grid" style={{ marginTop: '12px' }}>
        <div className="card mvp-stat-card" style={{ padding: '10px' }}>
          <div className="mvp-stat-label">Latest Runtime</div>
          <div style={{ fontWeight: 600, fontSize: '13px' }}>{formatRuntime(problem.latestRuntimeMs)}</div>
        </div>
        <div className="card mvp-stat-card" style={{ padding: '10px' }}>
          <div className="mvp-stat-label">Runtime Percentile</div>
          <div style={{ fontWeight: 600, fontSize: '13px' }} data-testid="detail-runtime-percentile">
            {formatPercentile(problem.runtimePercentile)}
          </div>
        </div>
        <div className="card mvp-stat-card" style={{ padding: '10px' }}>
          <div className="mvp-stat-label">Latest Memory</div>
          <div style={{ fontWeight: 600, fontSize: '13px' }}>{formatMemory(problem.latestMemoryBytes)}</div>
        </div>
        <div className="card mvp-stat-card" style={{ padding: '10px' }}>
          <div className="mvp-stat-label">Memory Percentile</div>
          <div style={{ fontWeight: 600, fontSize: '13px' }} data-testid="detail-memory-percentile">
            {formatPercentile(problem.memoryPercentile)}
          </div>
        </div>
      </div>

      {/* Evidence-based recommendations */}
      <div className="mvp-elig-box" style={{ marginTop: '10px' }} data-testid="problem-recommendations">
        <strong>Evidence-Based Recommendations</strong>
        <ul className="mvp-task-list" style={{ marginTop: '6px' }}>
          {recommendations.map((rec) => (
            <li key={rec.id} style={{ fontSize: '12px' }}>
              <span>{rec.message}</span>{' '}
              <span className="mvp-muted-note">({rec.evidence})</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Manual Capture of Platform Percentiles & Notes */}
      {onUpdateProblemMeta && (
        <form
          className="mvp-form-grid"
          style={{ marginTop: '10px' }}
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateProblemMeta(problem.canonicalProblemId || problem.id, {
              mistakeNotes: notesDraft,
              runtimePercentile: rtPctDraft === '' ? null : Number(rtPctDraft),
              memoryPercentile: memPctDraft === '' ? null : Number(memPctDraft),
              queryText: queryTextDraft
            });
          }}
        >
          <label className="mvp-field">
            <span>Self-Reported Runtime Percentile (optional, 0–100)</span>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={rtPctDraft}
              onChange={(e) => setRtPctDraft(e.target.value)}
              placeholder="Leave blank if not shown"
            />
          </label>
          <label className="mvp-field">
            <span>Self-Reported Memory Percentile (optional, 0–100)</span>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={memPctDraft}
              onChange={(e) => setMemPctDraft(e.target.value)}
              placeholder="Leave blank if not shown"
            />
          </label>
          <label className="mvp-field" style={{ gridColumn: '1 / -1' }}>
            <span>Mistake Notes / Invariants / Edge Cases</span>
            <textarea rows={2} value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} />
          </label>
          {problem.domain === 'sql' && (
            <label className="mvp-field" style={{ gridColumn: '1 / -1' }}>
              <span>Opt-in Saved SQL Query (stored locally only)</span>
              <textarea
                rows={3}
                value={queryTextDraft}
                onChange={(e) => setQueryTextDraft(e.target.value)}
                placeholder="Optional: paste your SQL solution here..."
                style={{ fontFamily: 'var(--mono)', fontSize: '12px' }}
              />
            </label>
          )}
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary btn-xs">Save Notes &amp; Metrics</button>
            {onAppendAttempt && !problem.independentSolved && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() =>
                  onAppendAttempt(problem, {
                    solveType: 'independent',
                    notes: 'Confirmed independent solve from Problem Detail Panel'
                  })
                }
              >
                Confirm Independent Solve
              </button>
            )}
          </div>
        </form>
      )}

      {/* Attempt & Imported Submission Timeline */}
      <div style={{ marginTop: '12px' }}>
        <strong>Attempt &amp; Submission Timeline ({probAttempts.length} attempt(s), {probSubmissions.length} imported)</strong>
        {probAttempts.length === 0 ? (
          <div className="mvp-muted-note" style={{ marginTop: '4px' }}>No attempts logged yet.</div>
        ) : (
          <ul className="mvp-task-list" style={{ marginTop: '6px' }}>
            {[...probAttempts].reverse().map((att) => (
              <li key={att.id} style={{ fontSize: '12px' }}>
                <strong>{att.date}</strong> · {att.provider || 'manual'} ·{' '}
                {att.solveType === 'independent'
                  ? 'Independent'
                  : att.solveType === 'viewed_solution'
                    ? 'Viewed solution'
                    : att.solveType === 'imported_unconfirmed'
                      ? `Imported (${att.verdict || (att.accepted ? 'Accepted' : 'Attempted')} — independence unconfirmed)`
                      : 'Hint used'}{' '}
                ({att.language}{att.dialect ? ` / ${att.dialect}` : ''})
                {att.runtimeMs !== null && att.runtimeMs !== undefined ? ` · ${att.runtimeMs} ms` : ''}
                {att.notes ? ` — ${att.notes}` : ''}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
