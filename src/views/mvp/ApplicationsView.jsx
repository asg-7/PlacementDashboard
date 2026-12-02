import { useMemo, useState } from 'react';
import {
  ACTIVE_PROCESS_STATUSES,
  APPLICATION_STATUSES,
  evaluateQualityApplication,
  isSubmittedApplication
} from '../../utils/quality';
import {
  APPLICATIONS_CSV_TEMPLATE,
  buildCsvImportPreview,
  inferColumnMapping,
  isDuplicateApplication,
  parseCsvMatrix,
  serializeApplicationsToCsv
} from '../../utils/csv';

export default function ApplicationsView({ state, mutateState, addToast, onExportJson, downloadTextFile }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [editingApp, setEditingApp] = useState(null);
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvMatrix, setCsvMatrix] = useState([]);
  const [csvMapping, setCsvMapping] = useState({});
  const [pauseDaysInput, setPauseDaysInput] = useState('7');
  const [editingOfferId, setEditingOfferId] = useState(null);

  const applications = useMemo(() => state.applications || [], [state.applications]);
  const visibleApps = useMemo(
    () => applications.filter((a) => (showArchived ? true : !a.archived)),
    [applications, showArchived]
  );
  const todayIso = new Date().toISOString().slice(0, 10);

  const submittedCount = visibleApps.filter(isSubmittedApplication).length;
  const qualityCount = visibleApps.filter((a) => evaluateQualityApplication(a).isQuality).length;
  const offers = visibleApps.filter((a) => a.status === 'Offer');
  const otherActiveProcesses = visibleApps.filter((a) => ACTIVE_PROCESS_STATUSES.has(a.status));

  const followUpsDue = visibleApps.filter(
    (a) => a.followUpDate && a.followUpDate <= todayIso && !['Offer', 'Rejected', 'Withdrawn', 'Expired'].includes(a.status)
  );

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleApps.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.company} ${a.role} ${a.location || ''} ${a.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleApps, search, statusFilter]);

  const csvPreview = useMemo(() => {
    if (csvMatrix.length < 2) return null;
    return buildCsvImportPreview(csvMatrix, csvMapping, applications);
  }, [csvMatrix, csvMapping, applications]);

  const handleLoadCsvText = (text) => {
    const matrix = parseCsvMatrix(text);
    setCsvMatrix(matrix);
    if (matrix.length > 0) {
      setCsvMapping(inferColumnMapping(matrix[0]));
    }
  };

  const handleCsvFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => handleLoadCsvText(String(ev.target?.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmCsvImport = () => {
    if (!csvPreview) return;
    const toImport = csvPreview.rows.filter((r) => r.valid && !r.isDuplicate);
    if (toImport.length === 0) {
      addToast('No valid non-duplicate rows to import', 'warning');
      return;
    }

    mutateState((draft) => {
      toImport.forEach((row, idx) => {
        draft.applications.unshift({
          id: `app-csv-${Date.now()}-${idx}`,
          company: row.record.company,
          role: row.record.role,
          jobUrl: row.record.jobUrl,
          location: row.record.location,
          employmentType: 'full_time',
          salaryStatus: 'unknown',
          salaryRange: '',
          eligibilityResult: 'unclear',
          verificationLevel: 'unverified',
          status: row.record.status,
          dateSaved: todayIso,
          dateApplied: row.record.dateApplied,
          deadline: '',
          resumeVersion: '',
          referralContact: '',
          followUpDate: row.record.followUpDate,
          nextAction: '',
          notes: row.record.notes,
          companyResearchNote: '',
          source: row.record.source || 'CSV Import',
          tailoredCoverLetter: false,
          customisedResume: false,
          referralRequested: false,
          archived: false
        });
      });
    });

    addToast(`Imported ${toImport.length} applications (skipped ${csvPreview.duplicateCount} duplicates, ${csvPreview.errorCount} invalid)`, 'success');
    setShowCsvPanel(false);
    setCsvMatrix([]);
  };

  const handleSaveApplication = (e) => {
    e.preventDefault();
    const form = e.target;
    const company = form.company.value.trim();
    const role = form.role.value.trim();
    if (!company || !role) {
      addToast('Company and Role are required', 'warning');
      return;
    }

    const status = form.status.value;
    const rawDateApplied = form.dateApplied.value;
    const dateApplied =
      !rawDateApplied && ['Applied', 'OA Scheduled', 'OA Completed', 'Technical Interview', 'Managerial Interview', 'HR', 'Offer'].includes(status)
        ? todayIso
        : rawDateApplied;

    const nextObj = {
      company,
      role,
      jobUrl: form.jobUrl.value.trim(),
      location: form.location.value.trim(),
      employmentType: form.employmentType.value,
      salaryStatus: form.salaryStatus.value,
      salaryRange: form.salaryRange.value.trim(),
      eligibilityResult: form.eligibilityResult.value,
      verificationLevel: form.verificationLevel.value,
      status,
      dateSaved: form.dateSaved.value || todayIso,
      dateApplied,
      deadline: form.deadline.value,
      resumeVersion: form.resumeVersion.value.trim(),
      referralContact: form.referralContact.value.trim(),
      followUpDate: form.followUpDate.value,
      nextAction: form.nextAction.value.trim(),
      source: form.source.value.trim(),
      companyResearchNote: form.companyResearchNote.value.trim(),
      notes: form.notes.value.trim(),
      tailoredCoverLetter: form.tailoredCoverLetter.checked,
      customisedResume: form.customisedResume.checked,
      referralRequested: form.referralRequested.checked
    };

    if (!editingApp.id && isDuplicateApplication(nextObj, applications)) {
      addToast('Warning: Potential duplicate URL or Company+Role detected', 'warning');
    }

    mutateState((draft) => {
      if (editingApp.id) {
        const target = draft.applications.find((x) => x.id === editingApp.id);
        if (target) Object.assign(target, nextObj);
      } else {
        draft.applications.unshift({
          id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          archived: false,
          ...nextObj
        });
      }
    });

    setEditingApp(null);
    addToast('Application saved ✓', 'success');
  };

  const handleSaveOfferDetails = (e, appId) => {
    e.preventDefault();
    const form = e.target;
    mutateState((draft) => {
      const target = draft.applications.find((a) => a.id === appId);
      if (target) {
        target.offerDetails = {
          ctc: form.ctc.value.trim(),
          fixedPay: form.fixedPay.value.trim(),
          variablePay: form.variablePay.value.trim(),
          joiningDate: form.joiningDate.value,
          location: form.location.value.trim(),
          responseDeadline: form.responseDeadline.value
        };
      }
    });
    setEditingOfferId(null);
    addToast('Offer details saved ✓', 'success');
  };

  return (
    <div className="mvp-page">
      {/* §16 Offer-Received Workflow */}
      {offers.length > 0 && (
        <div className="card mvp-offer-card" data-testid="offer-workflow-banner">
          <div className="card-header-row">
            <div>
              <h3>Offer-Received Workflow ({offers.length} Offer{offers.length > 1 ? 's' : ''})</h3>
              <p className="mvp-muted-note">
                Other active processes and your study planner remain untouched unless you choose to adjust them.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                Pause new apps for
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={pauseDaysInput}
                  onChange={(e) => setPauseDaysInput(e.target.value)}
                  style={{ width: '60px' }}
                />
                days
              </label>
              <button
                className="btn btn-primary btn-xs"
                onClick={() => {
                  const days = Math.max(1, Number(pauseDaysInput) || 7);
                  const until = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
                  mutateState((draft) => {
                    draft.meta.pauseApplicationsUntil = until;
                  });
                  addToast(`New applications paused until ${until}`, 'success');
                }}
              >
                Pause New Applications
              </button>
              {state.meta?.pauseApplicationsUntil && (
                <span className="mvp-badge mvp-badge-likely_eligible">
                  Paused until {state.meta.pauseApplicationsUntil}
                </span>
              )}
            </div>
          </div>

          <div className="mvp-grid-2" style={{ marginTop: '12px' }}>
            <div>
              <h4>Offer Comparison Details</h4>
              {offers.map((offer) => (
                <div key={offer.id} className="mvp-offer-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{offer.company} — {offer.role}</strong>
                    <button
                      className="btn btn-ghost btn-xs"
                      onClick={() => setEditingOfferId(editingOfferId === offer.id ? null : offer.id)}
                    >
                      {editingOfferId === offer.id ? 'Close' : 'Record Offer Terms'}
                    </button>
                  </div>
                  {offer.offerDetails ? (
                    <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                      CTC: <strong>{offer.offerDetails.ctc || '—'}</strong> · Fixed: {offer.offerDetails.fixedPay || '—'} ·
                      Variable: {offer.offerDetails.variablePay || '—'} · Joining: {offer.offerDetails.joiningDate || '—'} ·
                      Location: {offer.offerDetails.location || '—'} · Reply by: {offer.offerDetails.responseDeadline || '—'}
                    </div>
                  ) : (
                    <div className="mvp-muted-note">No compensation/deadline breakdown recorded yet.</div>
                  )}

                  {editingOfferId === offer.id && (
                    <form onSubmit={(e) => handleSaveOfferDetails(e, offer.id)} className="mvp-inline-form" style={{ marginTop: '8px' }}>
                      <input name="ctc" placeholder="Total CTC (e.g. ₹10 LPA)" defaultValue={offer.offerDetails?.ctc || ''} />
                      <input name="fixedPay" placeholder="Fixed pay" defaultValue={offer.offerDetails?.fixedPay || ''} />
                      <input name="variablePay" placeholder="Variable pay" defaultValue={offer.offerDetails?.variablePay || ''} />
                      <input name="joiningDate" type="date" defaultValue={offer.offerDetails?.joiningDate || ''} />
                      <input name="location" placeholder="Location" defaultValue={offer.offerDetails?.location || offer.location || ''} />
                      <input name="responseDeadline" type="date" defaultValue={offer.offerDetails?.responseDeadline || ''} />
                      <button type="submit" className="btn btn-primary btn-xs">Save Terms</button>
                    </form>
                  )}
                </div>
              ))}
            </div>

            <div>
              <h4>Other Active Processes ({otherActiveProcesses.length})</h4>
              {otherActiveProcesses.length === 0 ? (
                <div className="mvp-muted-note">No other active application processes recorded.</div>
              ) : (
                <ul className="mvp-task-list">
                  {otherActiveProcesses.map((proc) => (
                    <li key={proc.id} style={{ fontSize: '12px' }}>
                      <strong>{proc.company}</strong> — {proc.role} ({proc.status})
                      {proc.salaryRange ? ` · ${proc.salaryRange}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HEADER & ACTIONS */}
      <div className="card">
        <div className="card-header-row">
          <div>
            <h2>Applications Tracker</h2>
            <p className="mvp-muted-note">
              Total: <strong>{visibleApps.length}</strong> · Submitted (Applied+): <strong>{submittedCount}</strong> ·{' '}
              Quality Applications: <strong data-testid="quality-app-count">{qualityCount}</strong> ·{' '}
              Follow-ups due: <strong>{followUpsDue.length}</strong>
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-sm" onClick={() => setEditingApp({})}>
              + Add Application
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowCsvPanel(!showCsvPanel)}>
              {showCsvPanel ? 'Close CSV Import' : 'Import CSV'}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() =>
                downloadTextFile(
                  `applications-${todayIso}.csv`,
                  serializeApplicationsToCsv(visibleApps),
                  'text/csv;charset=utf-8'
                )
              }
            >
              Export CSV
            </button>
            <button className="btn btn-ghost btn-sm" onClick={onExportJson}>
              Export JSON
            </button>
          </div>
        </div>

        <div className="mvp-filters-row" style={{ marginTop: '12px' }}>
          <input
            type="search"
            placeholder="Search company, role, location..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            {APPLICATION_STATUSES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
          <label className="mvp-check-row">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            <span>Show archived</span>
          </label>
        </div>
      </div>

      {/* FOLLOW-UP REMINDERS */}
      {followUpsDue.length > 0 && (
        <div className="mvp-banner mvp-banner-info">
          <div>
            <strong>Follow-ups due ({followUpsDue.length}):</strong>{' '}
            {followUpsDue.map((f) => `${f.company} (${f.followUpDate})`).join(', ')}
          </div>
        </div>
      )}

      {/* CSV IMPORT PANEL */}
      {showCsvPanel && (
        <div className="card" data-testid="csv-import-panel">
          <div className="card-header-row">
            <h3>Import Applications from CSV</h3>
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => downloadTextFile('applications-template.csv', APPLICATIONS_CSV_TEMPLATE, 'text/csv;charset=utf-8')}
            >
              Download CSV Template
            </button>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '10px', alignItems: 'center' }}>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} data-testid="csv-file-input" />
            <span className="mvp-muted-note">Or paste CSV below:</span>
          </div>
          <textarea
            rows={4}
            placeholder="Paste CSV rows with headers..."
            style={{ width: '100%', marginTop: '8px' }}
            onChange={(e) => handleLoadCsvText(e.target.value)}
          />

          {csvMatrix.length > 0 && (
            <div style={{ marginTop: '12px' }}>
              <h4>Column Mapping</h4>
              <div className="mvp-form-grid">
                {['company', 'role', 'jobUrl', 'location', 'dateApplied', 'status', 'source', 'followUpDate', 'notes'].map((field) => (
                  <label key={field} className="mvp-field">
                    <span>{field}</span>
                    <select
                      value={csvMapping[field] ?? ''}
                      onChange={(e) =>
                        setCsvMapping((prev) => ({
                          ...prev,
                          [field]: e.target.value === '' ? undefined : Number(e.target.value)
                        }))
                      }
                    >
                      <option value="">-- unmapped --</option>
                      {csvMatrix[0].map((header, idx) => (
                        <option key={idx} value={idx}>{header}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}

          {csvPreview && (
            <div style={{ marginTop: '12px' }}>
              <div className="mvp-muted-note">
                Preview: <strong>{csvPreview.rows.length}</strong> rows · Valid: <strong>{csvPreview.validCount}</strong> ·
                Errors: <strong>{csvPreview.errorCount}</strong> · Duplicates (skipped, never overwritten):{' '}
                <strong>{csvPreview.duplicateCount}</strong>
              </div>
              <div className="mvp-table-wrap" style={{ marginTop: '8px' }}>
                <table className="mvp-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Company</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Applied Date</th>
                      <th>Validation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csvPreview.rows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td>{r.rowNumber}</td>
                        <td>{r.record.company}</td>
                        <td>{r.record.role}</td>
                        <td>{r.record.status}</td>
                        <td>{r.record.dateApplied || '—'}</td>
                        <td>
                          {!r.valid ? (
                            <span className="mvp-badge mvp-badge-likely_ineligible">{r.errors.join('; ')}</span>
                          ) : r.isDuplicate ? (
                            <span className="mvp-badge mvp-badge-warn">Duplicate (will skip)</span>
                          ) : (
                            <span className="mvp-badge mvp-badge-likely_eligible">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className="btn btn-primary btn-sm"
                style={{ marginTop: '10px' }}
                onClick={handleConfirmCsvImport}
              >
                Import Valid Non-Duplicate Rows
              </button>
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT FORM */}
      {editingApp && (
        <form onSubmit={handleSaveApplication} className="card" data-testid="application-form">
          <h3>{editingApp.id ? 'Edit Application' : 'Add Application'}</h3>
          <div className="mvp-form-grid">
            <label className="mvp-field">
              <span>Company *</span>
              <input name="company" defaultValue={editingApp.company || ''} required />
            </label>
            <label className="mvp-field">
              <span>Role *</span>
              <input name="role" defaultValue={editingApp.role || ''} required />
            </label>
            <label className="mvp-field">
              <span>Job URL</span>
              <input name="jobUrl" defaultValue={editingApp.jobUrl || ''} />
            </label>
            <label className="mvp-field">
              <span>Location</span>
              <input name="location" defaultValue={editingApp.location || ''} />
            </label>
            <label className="mvp-field">
              <span>Employment Type</span>
              <select name="employmentType" defaultValue={editingApp.employmentType || 'full_time'}>
                <option value="full_time">Full-time</option>
                <option value="internship">Internship</option>
                <option value="apprenticeship">Apprenticeship</option>
                <option value="contract">Contract</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Status</span>
              <select name="status" defaultValue={editingApp.status || 'Saved'}>
                {APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Verification Level</span>
              <select name="verificationLevel" defaultValue={editingApp.verificationLevel || 'unverified'}>
                <option value="unverified">unverified</option>
                <option value="link_checked">link_checked</option>
                <option value="manually_confirmed">manually_confirmed</option>
                <option value="auto_verified">auto_verified</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Eligibility Result</span>
              <select name="eligibilityResult" defaultValue={editingApp.eligibilityResult || 'unclear'}>
                <option value="likely_eligible">likely_eligible</option>
                <option value="unclear">unclear</option>
                <option value="likely_ineligible">likely_ineligible</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Salary Status</span>
              <select name="salaryStatus" defaultValue={editingApp.salaryStatus || 'unknown'}>
                <option value="unknown">unknown</option>
                <option value="disclosed">disclosed</option>
                <option value="ask_recruiter">ask_recruiter</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Salary Range (if disclosed)</span>
              <input name="salaryRange" defaultValue={editingApp.salaryRange || ''} />
            </label>
            <label className="mvp-field">
              <span>Date Saved</span>
              <input name="dateSaved" type="date" defaultValue={editingApp.dateSaved || todayIso} />
            </label>
            <label className="mvp-field">
              <span>Date Applied</span>
              <input name="dateApplied" type="date" defaultValue={editingApp.dateApplied || ''} />
            </label>
            <label className="mvp-field">
              <span>Deadline</span>
              <input name="deadline" type="date" defaultValue={editingApp.deadline || ''} />
            </label>
            <label className="mvp-field">
              <span>Follow-up Date</span>
              <input name="followUpDate" type="date" defaultValue={editingApp.followUpDate || ''} />
            </label>
            <label className="mvp-field">
              <span>Resume Version (for Quality count)</span>
              <input name="resumeVersion" defaultValue={editingApp.resumeVersion || ''} placeholder="e.g. Data_Analyst_v3.pdf" />
            </label>
            <label className="mvp-field">
              <span>Referral / Contact</span>
              <input name="referralContact" defaultValue={editingApp.referralContact || ''} />
            </label>
            <label className="mvp-field">
              <span>Source</span>
              <input name="source" defaultValue={editingApp.source || ''} placeholder="Official portal / LinkedIn" />
            </label>
            <label className="mvp-field">
              <span>Next Action</span>
              <input name="nextAction" defaultValue={editingApp.nextAction || ''} />
            </label>
          </div>

          <div className="mvp-pill-row" style={{ marginTop: '10px' }}>
            <label className="mvp-check-row">
              <input name="customisedResume" type="checkbox" defaultChecked={Boolean(editingApp.customisedResume)} />
              <span>Customised resume</span>
            </label>
            <label className="mvp-check-row">
              <input name="tailoredCoverLetter" type="checkbox" defaultChecked={Boolean(editingApp.tailoredCoverLetter)} />
              <span>Tailored cover letter</span>
            </label>
            <label className="mvp-check-row">
              <input name="referralRequested" type="checkbox" defaultChecked={Boolean(editingApp.referralRequested)} />
              <span>Referral requested</span>
            </label>
          </div>

          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Company Research Note (required for Quality Application)</span>
            <textarea name="companyResearchNote" rows={2} defaultValue={editingApp.companyResearchNote || ''} placeholder="One meaningful line on product, team, or interview focus..." />
          </label>
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Notes</span>
            <textarea name="notes" rows={2} defaultValue={editingApp.notes || ''} />
          </label>

          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button type="submit" className="btn btn-primary btn-sm">Save Application</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingApp(null)}>Cancel</button>
          </div>
        </form>
      )}

      {/* SIMPLE LIST VIEW (§5) */}
      {filteredApps.length === 0 ? (
        <div className="card mvp-empty">
          No applications match your filter. Save a job from <strong>Jobs</strong>, click <strong>+ Add Application</strong>, or <strong>Import CSV</strong>.
        </div>
      ) : (
        <div className="mvp-stack">
          {filteredApps.map((app) => {
            const qEval = evaluateQualityApplication(app);
            const dup = isDuplicateApplication(
              app,
              applications.filter((other) => other.id !== app.id)
            );
            return (
              <div key={app.id} className="card mvp-app-row" data-testid={`app-item-${app.id}`}>
                <div className="mvp-job-top">
                  <div>
                    <div className="mvp-job-title-row">
                      <strong>{app.company}</strong>
                      <span>— {app.role}</span>
                      {qEval.isQuality ? (
                        <span className="mvp-badge mvp-badge-likely_eligible">Quality ✓</span>
                      ) : (
                        <span className="mvp-badge mvp-badge-neutral" title={qEval.missing.join(' | ')}>
                          Not Quality ({qEval.missing.length} missing)
                        </span>
                      )}
                      {dup && <span className="mvp-badge mvp-badge-warn">Duplicate match</span>}
                      {app.archived && <span className="mvp-badge mvp-badge-neutral">Archived</span>}
                    </div>
                    <div className="mvp-muted-note">
                      Verification: <strong>{app.verificationLevel || 'unverified'}</strong> · Eligibility:{' '}
                      <strong>{app.eligibilityResult || 'unclear'}</strong> · Applied:{' '}
                      {app.dateApplied || 'Not yet'} · Follow-up: {app.followUpDate || '—'} · Source: {app.source || '—'}
                    </div>
                    {!qEval.isQuality && (
                      <div className="mvp-muted-note">
                        Quality criteria missing: {qEval.missing[0]}
                      </div>
                    )}
                  </div>

                  <div className="mvp-job-actions">
                    <select
                      aria-label={`Status for ${app.company} ${app.role}`}
                      value={app.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value;
                        mutateState((draft) => {
                          const target = draft.applications.find((x) => x.id === app.id);
                          if (target) {
                            target.status = nextStatus;
                            if (nextStatus === 'Applied' && !target.dateApplied) {
                              target.dateApplied = todayIso;
                            }
                          }
                        });
                      }}
                    >
                      {APPLICATION_STATUSES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    <button className="btn btn-ghost btn-xs" onClick={() => setEditingApp(app)}>
                      Edit
                    </button>
                    <button
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        mutateState((draft) => {
                          const target = draft.applications.find((x) => x.id === app.id);
                          if (target) target.archived = !target.archived;
                        })
                      }
                    >
                      {app.archived ? 'Restore' : 'Archive'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
