import { useState } from 'react';
import AccountSyncHub from '../../components/shared/AccountSyncHub';
import { ConfirmDialog, StateBanner } from '../../components/shared/StatePatterns';
import {
  DEFAULT_JOB_SEARCH_PROFILE,
  DEFAULT_VERIFIED_CV_SUMMARY,
  TARGET_ROLE_OPTIONS
} from '../../domain/jobIntelligence';
import { LOCAL_BRIDGE_URL, getLocalAiStatus, isDeployedHttpsOrigin } from '../../services/localAiBridge';
import {
  commitBackupRestore,
  previewRestoreBackup
} from '../../services/dataAccess';
import {
  DEFAULT_LOCATIONS,
  ROLE_LANES,
  detectLegacyKeys,
  estimateLocalStorageUsage,
  exportLegacyDataSnapshot,
  migrateLegacyExportInto2027,
  pruneOrphanedUnsavedDescriptions,
  saveLegacyBackupNamespace
} from '../../utils/storage';

export default function SettingsView({
  state,
  setState,
  mutateState,
  addToast,
  onExportJson,
  downloadTextFile,
  onReevaluateJobs,
  onNavigate
}) {
  const [settingsTab, setSettingsTab] = useState('all'); // 'all' | 'accounts' | 'ai' | 'backup' | 'career'
  const [newLocation, setNewLocation] = useState('');
  const [legacyKeys] = useState(() => detectLegacyKeys());
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreError, setRestoreError] = useState('');
  const [importReport, setImportReport] = useState(null);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [confirmPruneOpen, setConfirmPruneOpen] = useState(false);
  const [aiStatusInfo, setAiStatusInfo] = useState(null);
  const [checkingAi, setCheckingAi] = useState(false);
  const storageStats = estimateLocalStorageUsage();
  const s = state.settings || {};
  const jobSearchProfile = {
    ...DEFAULT_JOB_SEARCH_PROFILE,
    ...(state.userPreferences?.jobSearchProfile || {})
  };
  const cvProfile = {
    ...DEFAULT_VERIFIED_CV_SUMMARY,
    ...(state.userPreferences?.cvProfile || {})
  };

  const handleToggleLane = (lane) => {
    mutateState((draft) => {
      const current = draft.settings.preferredJobLanes || [];
      if (current.includes(lane)) {
        draft.settings.preferredJobLanes = current.filter((x) => x !== lane);
      } else {
        draft.settings.preferredJobLanes = [...current, lane];
      }
    });
  };

  const handleToggleWorkMode = (mode) => {
    mutateState((draft) => {
      const current = draft.settings.workModes || [];
      if (current.includes(mode)) {
        draft.settings.workModes = current.filter((x) => x !== mode);
      } else {
        draft.settings.workModes = [...current, mode];
      }
    });
  };

  const handleAddLocation = (e) => {
    e.preventDefault();
    const loc = newLocation.trim();
    if (!loc) return;
    mutateState((draft) => {
      const existing = draft.settings.preferredLocations || [];
      if (!existing.includes(loc)) {
        draft.settings.preferredLocations = [...existing, loc];
      }
    });
    setNewLocation('');
  };

  const handleImportJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreError('');
    setImportReport(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawText = String(ev.target?.result || '');
      const preview = previewRestoreBackup(rawText, state);
      if (!preview.ok) {
        setRestorePreview(null);
        setRestoreError(preview.error || 'Unrecognized or invalid JSON backup.');
        addToast(preview.error || 'Backup validation failed', 'warning');
        return;
      }
      if (preview.kind === 'legacy_v2') {
        setRestorePreview(preview);
        return;
      }
      setRestorePreview(preview);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyCanonicalRestore = (overwriteUserFields) => {
    if (!restorePreview || restorePreview.kind !== 'canonical') return;
    const res = commitBackupRestore(restorePreview, state, { overwriteUserFields });
    if (!res.ok) {
      setRestoreError(res.error || 'Restore failed.');
      addToast(res.error || 'Restore failed', 'error');
      return;
    }
    setState(res.nextState);
    setImportReport(res.report);
    setRestorePreview(null);
    setConfirmOverwriteOpen(false);
    addToast(
      `Restored backup: +${res.report.added} added, ${res.report.updated} updated ✓`,
      'success'
    );
  };

  const handleApplyLegacyRestore = () => {
    if (!restorePreview || restorePreview.kind !== 'legacy_v2') return;
    const migrated = migrateLegacyExportInto2027(restorePreview.payload, state);
    setState(migrated);
    setRestorePreview(null);
    setImportReport({
      ok: true,
      appliedAt: new Date().toISOString(),
      migratedFrom: 'legacy_v2',
      added: migrated.applications.length - (state.applications?.length || 0),
      updated: 0,
      preservedConflicts: 0,
      overwrittenConflicts: 0,
      skippedInvalid: 0,
      unchanged: 0
    });
    addToast('Legacy JSON export safely imported into 2027 state ✓', 'success');
  };

  const handleConfirmPrune = () => {
    onExportJson();
    const { state: prunedState, prunedCount } = pruneOrphanedUnsavedDescriptions(state);
    setState(prunedState);
    setConfirmPruneOpen(false);
    addToast(`Backup exported and pruned ${prunedCount} stale unsaved JD(s) ✓`, 'success');
  };

  return (
    <div className="mvp-page">
      <div className="card" style={{ padding: '12px 18px' }}>
        <div className="ui-tabs" role="tablist" aria-label="Settings sections">
          {[
            { id: 'all', label: 'All Settings' },
            { id: 'accounts', label: 'Accounts & Integrations' },
            { id: 'ai', label: 'Local AI, CV & Search Profile' },
            { id: 'backup', label: 'Backup & Storage' },
            { id: 'career', label: 'Career & Eligibility Config' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`ui-tab ${settingsTab === t.id ? 'active' : ''}`}
              onClick={() => setSettingsTab(t.id)}
              data-testid={`settings-tab-${t.id}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* §15 REQUIRED LOCAL-ONLY DISCLOSURE */}
      <div className="mvp-banner mvp-banner-warn" role="note" data-testid="local-storage-disclosure">
        <div>
          <strong>Local-only storage notice:</strong> Your data is stored in this browser only. It does not automatically sync across devices. Export a backup regularly.
        </div>
        <button className="btn btn-primary btn-xs" onClick={onExportJson}>
          One-Tap JSON Export
        </button>
      </div>

      {(settingsTab === 'all' || settingsTab === 'accounts') && (
        <AccountSyncHub
          state={state}
          mutateState={mutateState}
          addToast={addToast}
          onNavigate={onNavigate}
        />
      )}

      {/* §1 USER & CAREER CONFIGURATION */}
      {(settingsTab === 'all' || settingsTab === 'career') && (
      <div className="card">
        <h2>User &amp; Career Configuration</h2>
        <p className="mvp-muted-note">
          Unconfirmed fields remain blank or unknown until you confirm them for eligibility checks.
        </p>

        <div className="mvp-form-grid" style={{ marginTop: '12px' }}>
          <label className="mvp-field">
            <span>Graduation Year</span>
            <input
              type="number"
              value={s.graduationYear ?? 2027}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.graduationYear = Number(e.target.value) || 2027;
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>Confirmed Graduation Date</span>
            <input
              type="date"
              value={s.confirmedGraduationDate || ''}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.confirmedGraduationDate = e.target.value;
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>Degree Title</span>
            <input
              value={s.degreeTitle || ''}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.degreeTitle = e.target.value;
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>College / University</span>
            <input
              value={s.college || ''}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.college = e.target.value;
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>Current CGPA (leave blank if unconfirmed)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="10"
              placeholder="Unconfirmed"
              value={s.currentCgpa || ''}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.currentCgpa = e.target.value;
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>Backlog Status</span>
            <select
              value={s.backlogStatus || 'unknown'}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.backlogStatus = e.target.value;
                })
              }
            >
              <option value="unknown">unknown</option>
              <option value="no_backlogs">No backlogs ever</option>
              <option value="past_cleared">Past backlogs cleared</option>
              <option value="active_backlogs">Active backlogs</option>
            </select>
          </label>
          <label className="mvp-field">
            <span>Active Backlogs?</span>
            <select
              value={String(s.hasActiveBacklogs ?? 'unknown')}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.hasActiveBacklogs = e.target.value;
                })
              }
            >
              <option value="unknown">unknown</option>
              <option value="false">No active backlogs</option>
              <option value="true">Yes, active backlogs</option>
            </select>
          </label>
          <label className="mvp-field">
            <span>Minimum Compensation Target (₹ LPA)</span>
            <input
              type="number"
              min="1"
              value={s.minCompensationLpa ?? 8}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.minCompensationLpa = Number(e.target.value) || 8;
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>Joining After Graduation Required?</span>
            <select
              value={String(s.joiningAfterGraduationRequired ?? 'unknown')}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.joiningAfterGraduationRequired = e.target.value;
                })
              }
            >
              <option value="unknown">unknown</option>
              <option value="true">Yes (must join after graduation)</option>
              <option value="false">No (can join earlier if allowed)</option>
            </select>
          </label>
          <label className="mvp-field">
            <span>Relocation Willingness</span>
            <select
              value={s.relocationWillingness || 'unknown'}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.relocationWillingness = e.target.value;
                })
              }
            >
              <option value="unknown">unknown</option>
              <option value="willing">Willing to relocate</option>
              <option value="conditional">Conditional (depends on CTC/city)</option>
              <option value="not_willing">Not willing</option>
            </select>
          </label>
          <label className="mvp-field">
            <span>Work Experience (where relevant)</span>
            <input
              placeholder="e.g. TSDPL internship / None"
              value={s.workExperience || ''}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.workExperience = e.target.value;
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>DSA Weak Pattern Threshold (%)</span>
            <input
              type="number"
              min="10"
              max="90"
              value={state.userPreferences?.weakPatternThresholdPct ?? 50}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.weakPatternThresholdPct = Math.max(10, Math.min(90, Number(e.target.value) || 50));
                })
              }
              data-testid="settings-weak-dsa-threshold"
            />
          </label>
          <label className="mvp-field">
            <span>SQL Weak Topic Threshold (%)</span>
            <input
              type="number"
              min="10"
              max="90"
              value={state.userPreferences?.sqlWeakThresholdPct ?? 50}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.sqlWeakThresholdPct = Math.max(10, Math.min(90, Number(e.target.value) || 50));
                })
              }
              data-testid="settings-weak-sql-threshold"
            />
          </label>
          <label className="mvp-field">
            <span>Preferred Video Language</span>
            <select
              value={state.userPreferences?.preferredVideoLanguage || 'both'}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.preferredVideoLanguage = e.target.value;
                })
              }
            >
              <option value="both">Both (English &amp; Hindi/Hinglish)</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi / Hinglish</option>
            </select>
          </label>
        </div>

        <div className="mvp-pill-row" style={{ marginTop: '12px' }}>
          <label className="mvp-check-row">
            <input
              type="checkbox"
              checked={Boolean(s.compensationNegotiable)}
              onChange={(e) =>
                mutateState((d) => {
                  d.settings.compensationNegotiable = e.target.checked;
                })
              }
            />
            <span>Compensation negotiable</span>
          </label>
          {['remote', 'hybrid', 'on-site'].map((mode) => (
            <label key={mode} className="mvp-check-row">
              <input
                type="checkbox"
                checked={(s.workModes || []).includes(mode)}
                onChange={() => handleToggleWorkMode(mode)}
              />
              <span>{mode}</span>
            </label>
          ))}
        </div>

        <h4 style={{ marginTop: '14px' }}>Verified Candidate Skills (used for Top 10 Skill Overlap Scoring)</h4>
        <p className="mvp-muted-note">
          Only skills you explicitly confirm here are matched against job requirements. Unconfirmed skills receive 0 overlap bonus.
        </p>
        <div className="mvp-pill-row" style={{ marginTop: '6px' }}>
          {['Python', 'SQL', 'C', 'Machine Learning', 'Data Analytics', 'Pandas', 'FastAPI', 'Docker', 'Git'].map((skill) => {
            const checked = (s.verifiedSkills || []).includes(skill);
            return (
              <label key={skill} className="mvp-check-row">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    mutateState((d) => {
                      const cur = d.settings.verifiedSkills || [];
                      d.settings.verifiedSkills = checked
                        ? cur.filter((x) => x !== skill)
                        : [...cur, skill];
                    })
                  }
                />
                <span>{skill}</span>
              </label>
            );
          })}
        </div>

        <h4 style={{ marginTop: '14px' }}>Preferred Job Lanes</h4>
        <div className="mvp-pill-row" style={{ marginTop: '6px' }}>
          {ROLE_LANES.map((lane) => (
            <label key={lane} className="mvp-check-row">
              <input
                type="checkbox"
                checked={(s.preferredJobLanes || []).includes(lane)}
                onChange={() => handleToggleLane(lane)}
              />
              <span>{lane}</span>
            </label>
          ))}
        </div>

        <h4 style={{ marginTop: '14px' }}>
          Preferred Locations ({s.locationsConfirmed ? 'Confirmed ✓' : 'Suggested defaults — please confirm'})
        </h4>
        <div className="mvp-pill-row" style={{ marginTop: '6px' }}>
          {(s.preferredLocations || DEFAULT_LOCATIONS).map((loc) => (
            <span key={loc} className="mvp-chip">
              {loc}
              <button
                type="button"
                aria-label={`Remove ${loc}`}
                onClick={() =>
                  mutateState((d) => {
                    d.settings.preferredLocations = (d.settings.preferredLocations || []).filter((x) => x !== loc);
                  })
                }
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <form onSubmit={handleAddLocation} style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
          <input
            placeholder="Add location..."
            value={newLocation}
            onChange={(e) => setNewLocation(e.target.value)}
          />
          <button type="submit" className="btn btn-ghost btn-xs">Add Location</button>
          <button
            type="button"
            className="btn btn-primary btn-xs"
            onClick={() =>
              mutateState((d) => {
                d.settings.locationsConfirmed = true;
              })
            }
          >
            {s.locationsConfirmed ? 'Locations Confirmed ✓' : 'Confirm Locations'}
          </button>
          {onReevaluateJobs && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={onReevaluateJobs}>
              Re-evaluate Jobs with Current Settings
            </button>
          )}
        </form>
      </div>
      )}

      {/* §15 BACKUP, STORAGE & LEGACY MIGRATION */}
      {(settingsTab === 'all' || settingsTab === 'backup') && (
      <div className="card">
        <h3>Backup, Storage Usage &amp; Safe Legacy Migration</h3>
        <div className="mvp-muted-note" style={{ marginBottom: '10px' }}>
          Schema: <strong>{state.schemaVersion || '2027.3'}</strong> · Last JSON export:{' '}
          <strong>{state.meta?.lastExportAt ? state.meta.lastExportAt.slice(0, 16).replace('T', ' ') : 'Never'}</strong> ·{' '}
          Changes since export: <strong>{state.meta?.mutationsSinceLastExport || 0}</strong> (reminder triggers at &gt;48h or 10+ changes) ·{' '}
          Estimated LocalStorage used: <strong>{(storageStats.totalBytes / 1024).toFixed(1)} KB</strong> (~{storageStats.pct}% of typical ~5 MB browser estimate).
        </div>
        {storageStats.highUsage && (
          <div className="mvp-banner mvp-banner-warn" style={{ marginBottom: '10px' }}>
            Storage usage is high. Export a backup and prune stale unsaved JDs.
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button className="btn btn-primary btn-sm" onClick={onExportJson}>
            Export All 2027 Data (JSON)
          </button>
          <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
            Import JSON Backup / Exported Legacy
            <input type="file" accept=".json" onChange={handleImportJson} style={{ display: 'none' }} data-testid="restore-json-input" />
          </label>
          <button className="btn btn-ghost btn-sm" onClick={() => setConfirmPruneOpen(true)}>
            Export &amp; Prune Old Unsaved JDs (&gt;30d)
          </button>
        </div>

        {restoreError && (
          <div style={{ marginTop: '12px' }}>
            <StateBanner
              tone="error"
              title="Restore Rejected"
              message={restoreError}
              onDismiss={() => setRestoreError('')}
              testId="restore-error-banner"
            />
          </div>
        )}

        {restorePreview && (
          <div className="mvp-elig-box" style={{ marginTop: '12px' }} data-testid="restore-preview-panel">
            <div className="card-header-row" style={{ marginBottom: '8px' }}>
              <strong>
                Restore Preview ({restorePreview.kind === 'legacy_v2' ? 'Legacy v2 Export' : `Canonical Schema ${state.schemaVersion}`})
              </strong>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setRestorePreview(null)}>
                Cancel Preview
              </button>
            </div>
            {restorePreview.kind === 'legacy_v2' ? (
              <div>
                <p className="mvp-muted-note" style={{ marginBottom: '8px' }}>
                  Legacy `placementOS.v2` backup detected. Existing 2027 records and DSA logs will be preserved and non-duplicate items appended.
                </p>
                <button type="button" className="btn btn-primary btn-xs" onClick={handleApplyLegacyRestore}>
                  Import Legacy Snapshot Safely
                </button>
              </div>
            ) : (
              <div>
                <div className="mvp-muted-note" style={{ marginBottom: '8px' }}>
                  Additions: <strong>{restorePreview.summary.additions}</strong> · Updates:{' '}
                  <strong>{restorePreview.summary.updates}</strong> · Conflicts:{' '}
                  <strong>{restorePreview.summary.conflicts}</strong> · Invalid/Skipped:{' '}
                  <strong>{restorePreview.summary.invalid}</strong> · Unchanged:{' '}
                  <strong>{restorePreview.summary.unchanged}</strong>
                </div>
                {restorePreview.conflicts.length > 0 && (
                  <ul className="mvp-task-list" style={{ marginBottom: '10px' }}>
                    {restorePreview.conflicts.slice(0, 8).map((c) => (
                      <li key={`${c.collection}-${c.id}`} style={{ fontSize: '12px' }}>
                        <strong>[{c.entityType}] {c.label}</strong>: {c.reasons.join('; ')}
                      </li>
                    ))}
                  </ul>
                )}
                {restorePreview.invalidRecords.length > 0 && (
                  <ul className="mvp-task-list" style={{ marginBottom: '10px' }}>
                    {restorePreview.invalidRecords.slice(0, 5).map((inv, idx) => (
                      <li key={idx} style={{ fontSize: '12px', color: '#f87171' }}>
                        <strong>Invalid [{inv.entityType}] {inv.label}:</strong> {inv.errors.join('; ')}
                      </li>
                    ))}
                  </ul>
                )}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    onClick={() => handleApplyCanonicalRestore(false)}
                    data-testid="restore-safe-merge-btn"
                  >
                    Restore Safely (Preserve Stronger User States)
                  </button>
                  {restorePreview.conflicts.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-danger btn-xs"
                      onClick={() => setConfirmOverwriteOpen(true)}
                      data-testid="restore-overwrite-btn"
                    >
                      Overwrite Conflicting User Fields ({restorePreview.conflicts.length})
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {importReport && (
          <div style={{ marginTop: '12px' }}>
            <StateBanner
              tone="success"
              title="Import Report"
              message={`Added ${importReport.added}, updated ${importReport.updated}, preserved ${importReport.preservedConflicts} conflict(s), overwritten ${importReport.overwrittenConflicts} conflict(s), skipped ${importReport.skippedInvalid} invalid record(s).`}
              onDismiss={() => setImportReport(null)}
              testId="restore-import-report"
            />
          </div>
        )}

        <ConfirmDialog
          open={confirmOverwriteOpen}
          testId="confirm-overwrite-restore-dialog"
          title="Overwrite conflicting user-owned fields?"
          description={`This will overwrite ${restorePreview?.conflicts?.length || 0} record(s) where your local application status, notes, DSA progress, or playlist completion differs from the backup file.`}
          confirmLabel="Overwrite Conflicts"
          tone="danger"
          onConfirm={() => handleApplyCanonicalRestore(true)}
          onCancel={() => setConfirmOverwriteOpen(false)}
        />

        <ConfirmDialog
          open={confirmPruneOpen}
          testId="confirm-prune-dialog"
          title="Export backup and prune stale unsaved JDs?"
          description="This exports a full JSON backup first, then prunes orphaned unsaved job descriptions older than 30 days. Applied jobs, saved jobs, and notes are never pruned."
          confirmLabel="Export & Prune"
          onConfirm={handleConfirmPrune}
          onCancel={() => setConfirmPruneOpen(false)}
        />

        <div className="mvp-elig-box" style={{ marginTop: '14px' }}>
          <strong>Legacy LocalStorage Keys Detected ({legacyKeys.length}):</strong>{' '}
          {legacyKeys.length === 0
            ? 'None found in this browser profile.'
            : `${legacyKeys.join(', ')} — Preserved untouched until you export and explicitly import.`}
          {legacyKeys.length > 0 && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <button
                className="btn btn-primary btn-xs"
                onClick={() => {
                  const snap = exportLegacyDataSnapshot();
                  downloadTextFile(
                    `placement-os-legacy-export-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(snap, null, 2),
                    'application/json'
                  );
                  addToast('Legacy data exported outside app ✓', 'success');
                }}
              >
                1. Export Legacy JSON
              </button>
              <button
                className="btn btn-ghost btn-xs"
                onClick={() => {
                  saveLegacyBackupNamespace();
                  addToast('Saved snapshot under placementOS.legacy_backup.v1 ✓', 'success');
                }}
              >
                2. Save Snapshot to legacy_backup
              </button>
            </div>
          )}
        </div>
      </div>
      )}

      {/* LOCAL AI (OLLAMA) & MASTER CV PROFILE */}
      {(settingsTab === 'all' || settingsTab === 'ai') && (
      <>
      <div className="card" data-testid="settings-local-ai-card">
        <div className="card-header-row">
          <div>
            <h2>Free Local AI (Ollama) &amp; Verified Master CV</h2>
            <p className="mvp-muted-note">
              Zero mandatory API keys or subscriptions. Recommended setup for 16 GB RAM: Ollama + <code>qwen3.5:4b</code> via local bridge (<code>{LOCAL_BRIDGE_URL}</code>). Deterministic JS matching works even when Ollama is stopped.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-xs"
            disabled={checkingAi}
            onClick={async () => {
              setCheckingAi(true);
              const res = await getLocalAiStatus();
              setAiStatusInfo(res);
              setCheckingAi(false);
            }}
            data-testid="check-ollama-status-btn"
          >
            {checkingAi ? 'Checking...' : 'Check Ollama Status'}
          </button>
        </div>

        {isDeployedHttpsOrigin() && (
          <StateBanner
            tone="info"
            title="Hosted HTTPS Mode vs Local AI Mode"
            message="Vercel cannot run Ollama on its servers. For local AI evaluation and CV drafting, open Placement OS locally (npm run dev + npm run bridge). Deterministic scoring and public feeds continue working on Vercel."
          />
        )}

        {aiStatusInfo && (
          <div className="mvp-elig-box" style={{ marginTop: '10px' }} data-testid="ollama-status-box">
            <strong>Status:</strong>{' '}
            <span className={`mvp-badge mvp-badge-${aiStatusInfo.ok ? 'likely_eligible' : aiStatusInfo.status === 'model_missing' || aiStatusInfo.status === 'stopped' ? 'warn' : 'neutral'}`}>
              {aiStatusInfo.status}
            </span>{' '}
            · Model: <code>{aiStatusInfo.model || 'qwen3.5:4b'}</code>
            <div className="mvp-muted-note" style={{ marginTop: '4px' }}>{aiStatusInfo.message}</div>
          </div>
        )}

        <div className="mvp-form-grid" style={{ marginTop: '12px' }}>
          <label className="mvp-field">
            <span>Candidate Name</span>
            <input
              value={cvProfile.fullName || ''}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.cvProfile = { ...cvProfile, fullName: e.target.value };
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>Verified Education Line</span>
            <input
              value={cvProfile.education || ''}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.cvProfile = { ...cvProfile, education: e.target.value };
                })
              }
            />
          </label>
          <label className="mvp-field" style={{ gridColumn: '1 / -1' }}>
            <span>Verified Skills (comma-separated — AI never invents unlisted skills)</span>
            <input
              value={(cvProfile.verifiedSkills || []).join(', ')}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.cvProfile = {
                    ...cvProfile,
                    verifiedSkills: e.target.value.split(',').map((x) => x.trim()).filter(Boolean)
                  };
                })
              }
              data-testid="cv-skills-input"
            />
          </label>
          <label className="mvp-field" style={{ gridColumn: '1 / -1' }}>
            <span>Verified Experience &amp; Internships (one per line)</span>
            <textarea
              rows={3}
              value={(cvProfile.verifiedExperience || []).join('\n')}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.cvProfile = {
                    ...cvProfile,
                    verifiedExperience: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)
                  };
                })
              }
            />
          </label>
        </div>
        <div style={{ marginTop: '8px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="btn btn-ghost btn-xs" style={{ cursor: 'pointer' }}>
            Upload Local CV Text (.txt/.md)
            <input
              type="file"
              accept=".txt,.md"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                  const text = String(ev.target?.result || '').slice(0, 15000);
                  mutateState((d) => {
                    if (!d.userPreferences) d.userPreferences = {};
                    d.userPreferences.cvProfile = { ...cvProfile, rawText: text };
                  });
                  addToast('Loaded local CV text into browser profile (never committed to GitHub) ✓', 'success');
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
          </label>
          <span className="mvp-muted-note" style={{ fontSize: '11px' }}>
            CV data stays in localStorage / local bridge `private/cv/` only — never sent to OpenAI or committed to Git.
          </span>
        </div>
      </div>

      {/* JOB SEARCH PROFILE (CITIES, SALARY, TARGET ROLES) */}
      <div className="card" data-testid="settings-job-search-profile">
        <h2>AI &amp; Scanner Job Search Profile</h2>
        <p className="mvp-muted-note">
          Controls deterministic hard eligibility and 100-point match scoring across Bengaluru, Hyderabad, Pune, Mumbai, ₹6–15 LPA, and fresher roles.
        </p>
        <div className="mvp-form-grid" style={{ marginTop: '10px' }}>
          <label className="mvp-field">
            <span>Min Salary (₹ LPA)</span>
            <input
              type="number"
              min="0"
              value={jobSearchProfile.minSalaryLpa ?? 6}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.jobSearchProfile = {
                    ...jobSearchProfile,
                    minSalaryLpa: Number(e.target.value) || 0
                  };
                })
              }
              data-testid="search-profile-min-lpa"
            />
          </label>
          <label className="mvp-field">
            <span>Max Salary Target (₹ LPA)</span>
            <input
              type="number"
              min="1"
              value={jobSearchProfile.maxSalaryLpa ?? 15}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.jobSearchProfile = {
                    ...jobSearchProfile,
                    maxSalaryLpa: Number(e.target.value) || 15
                  };
                })
              }
            />
          </label>
          <label className="mvp-field">
            <span>Max Experience Required (Years)</span>
            <input
              type="number"
              min="0"
              max="5"
              value={jobSearchProfile.experienceMaxYears ?? 2}
              onChange={(e) =>
                mutateState((d) => {
                  if (!d.userPreferences) d.userPreferences = {};
                  d.userPreferences.jobSearchProfile = {
                    ...jobSearchProfile,
                    experienceMaxYears: Math.max(0, Number(e.target.value) || 0)
                  };
                })
              }
            />
          </label>
        </div>

        <div style={{ marginTop: '10px' }}>
          <div style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px' }}>Preferred Cities</div>
          <div className="mvp-pill-row">
            {['Bengaluru', 'Hyderabad', 'Pune', 'Mumbai', 'Gurugram', 'Noida', 'Delhi', 'Chennai', 'Kolkata', 'Bhubaneswar'].map((city) => {
              const active = (jobSearchProfile.preferredCities || []).includes(city);
              return (
                <button
                  key={city}
                  type="button"
                  className={`btn btn-xs ${active ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() =>
                    mutateState((d) => {
                      if (!d.userPreferences) d.userPreferences = {};
                      const cur = jobSearchProfile.preferredCities || [];
                      d.userPreferences.jobSearchProfile = {
                        ...jobSearchProfile,
                        preferredCities: active ? cur.filter((c) => c !== city) : [...cur, city]
                      };
                    })
                  }
                >
                  {active ? `✓ ${city}` : city}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ marginTop: '10px' }}>
          <div style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px' }}>Target Roles ({(jobSearchProfile.targetRoles || []).length})</div>
          <div className="mvp-pill-row">
            {TARGET_ROLE_OPTIONS.map((role) => {
              const active = (jobSearchProfile.targetRoles || []).includes(role);
              return (
                <button
                  key={role}
                  type="button"
                  className={`btn btn-xs ${active ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() =>
                    mutateState((d) => {
                      if (!d.userPreferences) d.userPreferences = {};
                      const cur = jobSearchProfile.targetRoles || [];
                      d.userPreferences.jobSearchProfile = {
                        ...jobSearchProfile,
                        targetRoles: active ? cur.filter((r) => r !== role) : [...cur, role]
                      };
                    })
                  }
                >
                  {active ? `✓ ${role}` : role}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
