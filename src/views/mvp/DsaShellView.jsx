import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, StateBanner } from '../../components/shared/StatePatterns';
import {
  DEFAULT_REVISION_INTERVALS,
  DSA_PATTERNS,
  completeRevisionInDraft,
  computePatternHealthMap,
  getRevisionQueue,
  logDsaAttemptInDraft,
  mergeDsaProblemsNonDestructiveInDraft,
  normalizePatternName,
  parseRevisionIntervals,
  rescheduleRevisionInDraft
} from '../../domain/learningAndDsa';
import { neetcodeTopics } from '../../data/neetcode150';

const HEALTH_BADGE_MAP = {
  Weak: 'not_eligible',
  Developing: 'warn',
  Strong: 'likely_eligible',
  'Insufficient data': 'neutral',
  'Not started': 'neutral'
};

export default function DsaShellView({ state, mutateState, addToast, onNavigate, focusedTopic = '' }) {
  const initialPattern =
    focusedTopic && DSA_PATTERNS.some((p) => p.toLowerCase() === focusedTopic.toLowerCase())
      ? normalizePatternName(focusedTopic)
      : 'all';

  const [patternFilter, setPatternFilter] = useState(initialPattern);
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedProblemId, setExpandedProblemId] = useState(null);
  const [rescheduleDates, setRescheduleDates] = useState({});
  const [patternOverrides, setPatternOverrides] = useState({});
  const [intervalsDraft, setIntervalsDraft] = useState(() =>
    (state?.userPreferences?.revisionIntervalsDays || DEFAULT_REVISION_INTERVALS).join(', ')
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const dsaProblems = useMemo(() => state?.dsaProblems || [], [state?.dsaProblems]);
  const dsaAttempts = useMemo(() => state?.dsaAttempts || [], [state?.dsaAttempts]);
  const revisionIntervals = useMemo(
    () => parseRevisionIntervals(state?.userPreferences?.revisionIntervalsDays || DEFAULT_REVISION_INTERVALS),
    [state?.userPreferences?.revisionIntervalsDays]
  );

  const patternReport = useMemo(
    () =>
      computePatternHealthMap(dsaProblems, dsaAttempts, {
        todayIso,
        patternOverrides
      }),
    [dsaProblems, dsaAttempts, todayIso, patternOverrides]
  );

  const revisionQueue = useMemo(
    () => getRevisionQueue(dsaProblems, todayIso),
    [dsaProblems, todayIso]
  );

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dsaProblems.filter((p) => {
      if (patternFilter !== 'all') {
        const mapped = [
          normalizePatternName(p.primaryPattern),
          ...(p.secondaryPatterns || []).map(normalizePatternName)
        ];
        if (!mapped.includes(patternFilter)) return false;
      }
      if (q) {
        const hay = `${p.title} ${p.platformId || ''} ${p.primaryPattern} ${(p.aliases || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dsaProblems, patternFilter, search]);

  const handleLoadStarterProblems = () => {
    const starterList = [];
    for (const group of neetcodeTopics.slice(0, 5)) {
      for (const prob of group.problems.slice(0, 3)) {
        starterList.push({
          id: prob.id,
          canonicalProblemId: prob.id,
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

    mutateState?.((draft) => {
      logDsaAttemptInDraft(draft, {
        title,
        platform: form.platform.value,
        platformId: form.platformId.value.trim(),
        url: form.url.value.trim(),
        difficulty: form.difficulty.value,
        primaryPattern: form.primaryPattern.value,
        secondaryPatterns: secondaryRaw,
        language: form.language.value,
        solveType: form.solveType.value,
        complexityTime: form.complexityTime.value.trim(),
        complexitySpace: form.complexitySpace.value.trim(),
        mistakeNotes: form.mistakeNotes.value.trim()
      });
    });

    form.reset();
    setShowAddForm(false);
    addToast?.(`Logged attempt for "${title}" ✓`, 'success');
  };

  return (
    <div className="mvp-page" data-testid="view-dsa-shell">
      <PageHeader
        gate="Gate 2 · Learning & Interview Preparation"
        title="DSA Tracker & Pattern Map"
        subtitle="Canonical problems, append-only solve attempts (Independent / Hint used / Viewed solution), 14-pattern health, and spaced revisions."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowAddForm(!showAddForm)}
              data-testid="toggle-dsa-form-btn"
            >
              {showAddForm ? 'Close Attempt Form' : '+ Log Problem / Attempt'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLoadStarterProblems}
              data-testid="load-starter-dsa-btn"
            >
              Load Starter NeetCode Core
            </button>
            {onNavigate && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('preparation')}>
                Timer & Daily Log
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

      {/* SUMMARY STATS */}
      <div className="mvp-stat-grid">
        <div className="card mvp-stat-card">
          <div className="mvp-stat-label">Unique Problems</div>
          <div className="mvp-stat-value" data-testid="dsa-unique-total">{patternReport.totals.uniqueProblems}</div>
        </div>
        <div className="card mvp-stat-card">
          <div className="mvp-stat-label">Independently Solved</div>
          <div className="mvp-stat-value" data-testid="dsa-independent-total">{patternReport.totals.uniqueIndependentSolved}</div>
        </div>
        <div className="card mvp-stat-card">
          <div className="mvp-stat-label">Total Logged Attempts</div>
          <div className="mvp-stat-value" data-testid="dsa-attempts-total">{dsaAttempts.length}</div>
        </div>
        <div className="card mvp-stat-card">
          <div className="mvp-stat-label">Weak Patterns / Revisions Due</div>
          <div className="mvp-stat-value">
            {patternReport.weakCount} / {revisionQueue.dueOrOverdue.length}
          </div>
        </div>
      </div>

      {/* LOG PROBLEM / ATTEMPT FORM */}
      {showAddForm && (
        <form className="card" onSubmit={handleLogNewAttempt} data-testid="dsa-attempt-form">
          <h3>Log Canonical DSA Problem & Attempt</h3>
          <p className="mvp-muted-note">
            Every submission appends a new historical attempt. Viewed-solution or hint-assisted attempts never count toward independent solve rate, and prior independent solves never revert.
          </p>
          <div className="mvp-form-grid" style={{ marginTop: '10px' }}>
            <label className="mvp-field">
              <span>Problem Title *</span>
              <input name="title" placeholder="e.g. Two Sum" required />
            </label>
            <label className="mvp-field">
              <span>Platform</span>
              <select name="platform" defaultValue="LeetCode">
                <option value="LeetCode">LeetCode</option>
                <option value="HackerRank">HackerRank</option>
                <option value="GFG">GeeksforGeeks</option>
                <option value="TakeUForward">TakeUForward</option>
                <option value="Custom">Custom</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Platform ID</span>
              <input name="platformId" placeholder="e.g. LC-1" />
            </label>
            <label className="mvp-field">
              <span>Problem URL</span>
              <input name="url" placeholder="https://leetcode.com/problems/..." />
            </label>
            <label className="mvp-field">
              <span>Primary Pattern</span>
              <select
                name="primaryPattern"
                defaultValue={patternFilter !== 'all' ? patternFilter : 'Arrays & Hashing'}
              >
                {DSA_PATTERNS.map((pat) => (
                  <option key={pat} value={pat}>{pat}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Secondary Patterns (comma-separated)</span>
              <input name="secondaryPatterns" placeholder="e.g. Two Pointers" />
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
              <select name="language" defaultValue="Python">
                <option value="Python">Python</option>
                <option value="C">C</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Solve Type *</span>
              <select name="solveType" defaultValue="independent">
                <option value="independent">Independent (no hints/solution)</option>
                <option value="hint_used">Hint used (assisted)</option>
                <option value="viewed_solution">Viewed solution (assisted — not independent)</option>
              </select>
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
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Mistake Notes / Takeaways</span>
            <textarea name="mistakeNotes" rows={2} placeholder="Edge cases missed, invariant used..." />
          </label>
          <div className="mvp-action-row" style={{ marginTop: '10px' }}>
            <button type="submit" className="btn btn-primary btn-sm">Save Attempt</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAddForm(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* 14-PATTERN HEALTH MAP */}
      <div className="card" data-testid="dsa-pattern-map">
        <div className="card-header-row">
          <div>
            <h3>14-Pattern Health Map (Transparent Thresholds)</h3>
            <p className="mvp-muted-note">
              <strong>Weak rule:</strong> marked Weak only when (&ge; 2 attempted problems AND independent solve rate &lt; 50%) OR (&ge; 2 overdue revisions). Viewed solution never counts as independent.
            </p>
          </div>
          {patternFilter !== 'all' && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setPatternFilter('all')}>
              Clear Pattern Filter ({patternFilter})
            </button>
          )}
        </div>

        <div className="mvp-table-wrap" style={{ marginTop: '10px' }}>
          <table className="mvp-table">
            <thead>
              <tr>
                <th>Pattern</th>
                <th>Tracked</th>
                <th>Independent</th>
                <th>Assisted</th>
                <th>Unsolved</th>
                <th>Overdue Rev</th>
                <th>Indep. Rate</th>
                <th>Health & Reason</th>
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
                        onClick={() => setPatternFilter(active ? 'all' : st.pattern)}
                      >
                        {st.pattern}
                      </button>
                    </td>
                    <td>{st.totalTracked}</td>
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

      {/* SPACED REPETITION REVISION QUEUE */}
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

      {/* TRACKED CANONICAL PROBLEMS */}
      <div className="card">
        <div className="card-header-row">
          <h3>Canonical Problems & Attempt History ({filteredProblems.length})</h3>
          <div className="mvp-filters-row" style={{ marginTop: 0 }}>
            <input
              type="search"
              placeholder="Search problem title, alias..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select value={patternFilter} onChange={(e) => setPatternFilter(e.target.value)}>
              <option value="all">All 14 Patterns</option>
              {DSA_PATTERNS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        {filteredProblems.length === 0 ? (
          <EmptyState
            title="No matching DSA problems"
            description="Log your first problem attempt or load the NeetCode starter pack above."
          />
        ) : (
          <div className="mvp-stack" style={{ marginTop: '10px' }}>
            {filteredProblems.map((prob) => {
              const probAttempts = dsaAttempts.filter(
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
                        <span className="mvp-badge mvp-badge-neutral">{prob.language || 'Python'}</span>
                        <span className="mvp-badge mvp-badge-neutral">{prob.difficulty}</span>
                        {prob.independentSolved ? (
                          <span className="mvp-badge mvp-badge-likely_eligible">Independent ✓</span>
                        ) : prob.attemptCount > 0 ? (
                          <span className="mvp-badge mvp-badge-warn">Assisted / Practising</span>
                        ) : (
                          <span className="mvp-badge mvp-badge-neutral">Not started</span>
                        )}
                      </div>
                      <div className="mvp-muted-note">
                        Attempts: <strong>{prob.attemptCount || 0}</strong> · Last:{' '}
                        {prob.lastAttemptAt || '—'} · Next Revision: {prob.nextRevisionDate || 'Unscheduled'}
                        {prob.complexityTime ? ` · Time: ${prob.complexityTime}` : ''}
                        {prob.complexitySpace ? ` · Space: ${prob.complexitySpace}` : ''}
                      </div>
                    </div>

                    <div className="mvp-job-actions">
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
                        <select name="language" defaultValue={prob.language || 'Python'}>
                          <option value="Python">Python</option>
                          <option value="C">C</option>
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
    </div>
  );
}
