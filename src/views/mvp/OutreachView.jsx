import { useEffect, useMemo, useState } from 'react';
import { parseRouteParamsFromHash } from '../../shell/routes';
import {
  buildLinkedInContactsPreview,
  findLinkedInHeaderRowIndex,
  inferLinkedInColumnMapping,
  parseCsvMatrix,
  serializeOutreachToCsv
} from '../../utils/csv';

const CONTACT_TYPES = [
  'Existing LinkedIn connection',
  'KIIT alumni',
  'Employee',
  'Recently hired employee',
  'Recruiter',
  'Hiring manager',
  'Founder',
  'Other'
];

const OUTREACH_STAGES = [
  'Identified',
  'Connection Requested',
  'Connected',
  'Conversation Started',
  'Referral Requested',
  'Referred',
  'No Response',
  'Closed'
];

const DRAFT_VARIANTS = {
  existing_connection: {
    label: 'Existing LinkedIn connection',
    template:
      "Hi [Name], hope you're doing well! We're already connected here and I noticed the [team/product/role] opening at [company]. I'm a final-year B.Tech ECS student (2027 batch) and have been working on [specific project or relevant experience]. If you have a moment, I'd really appreciate any perspective or referral advice for the role."
  },
  kiit_alumnus: {
    label: 'KIIT alumnus (verified)',
    template:
      "Hi [Name], I'm a final-year Electronics and Computer Science student at KIIT (2027 batch). Seeing another KIIT alumnus working as [role] at [company] was encouraging. I've been building [specific project or relevant experience] and I'm very interested in [team/product/role]. Would you be open to a brief chat about your experience at [company]? No pressure at all if you're busy."
  },
  recently_joined: {
    label: 'Recently joined employee (confirmed)',
    template:
      "Hi [Name], congratulations on joining [company] as [role]! I'm a 2027 B.Tech ECS student working on [specific project or relevant experience] and looking closely at [team/product/role]. As someone who recently navigated the hiring process there, would you be open to sharing one quick tip on what the team values most?"
  },
  technical_employee: {
    label: 'Technical employee (verified post/project)',
    template:
      "Hi [Name], I read your recent [verified context] and appreciated your perspective. I'm a 2027 B.Tech ECS student working on [specific project or relevant experience] and exploring [team/product/role] at [company]. Would you be open to a short conversation about your work there?"
  },
  recruiter: {
    label: 'Recruiter',
    template:
      "Hi [Name], I'm Anubhav, a 2027 B.Tech ECS graduate from KIIT University with hands-on work in [specific project or relevant experience]. I applied/am preparing for [team/product/role] at [company] and wanted to ask whether this opening is open to 2027 graduates and what timeline your team is targeting. Thank you!"
  },
  founder_hm: {
    label: 'Founder / Hiring manager',
    template:
      "Hi [Name], I'm a 2027 B.Tech ECS student with experience in [specific project or relevant experience]. I'm very interested in [team/product/role] at [company] ([verified context]) and would welcome the chance to contribute. Would you be open to reviewing my profile or sharing if the team is currently hiring for entry-level roles?"
  }
};

function isSafeHttpUrl(url) {
  if (!url) return false;
  try {
    const p = new URL(String(url).trim());
    return p.protocol === 'http:' || p.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function OutreachView({ state, mutateState, addToast, downloadTextFile, onNavigate }) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [editingContact, setEditingContact] = useState(null);

  // Template composer (§12 / §9.5 observable-context variants)
  const [draftVariant, setDraftVariant] = useState('kiit_alumnus');
  const [tplName, setTplName] = useState('');
  const [tplRole, setTplRole] = useState('');
  const [tplCompany, setTplCompany] = useState('');
  const [tplProject, setTplProject] = useState('');
  const [tplTeam, setTplTeam] = useState('');
  const [tplVerifiedContext, setTplVerifiedContext] = useState('');
  const [tplText, setTplText] = useState(
    "Hi [Name], I'm a final-year Electronics and Computer Science student at KIIT (2027 batch). I noticed you're working as a [role] at [company]. I've been working on [specific project or relevant experience] and I'm particularly interested in [team/product/role]. Would you be open to a short conversation about your experience there? I'd really appreciate it. No pressure at all if you're busy."
  );

  // LinkedIn CSV import state (§9.3)
  const [showLinkedInImport, setShowLinkedInImport] = useState(false);
  const [liMatrix, setLiMatrix] = useState([]);
  const [liHeaderIdx, setLiHeaderIdx] = useState(0);
  const [liMapping, setLiMapping] = useState({});
  const [includePossibleMatches, setIncludePossibleMatches] = useState({});

  // Company match suggestions (§9.4)
  const [selectedJobIdForMatches, setSelectedJobIdForMatches] = useState('');

  const todayIso = new Date().toISOString().slice(0, 10);
  const contacts = useMemo(() => state.outreach || [], [state.outreach]);
  const jobs = useMemo(() => state.jobs || [], [state.jobs]);
  const jobsById = useMemo(() => {
    const map = new Map();
    for (const j of jobs) {
      map.set(j.id, j);
      if (j.canonical_job_id) map.set(j.canonical_job_id, j);
    }
    return map;
  }, [jobs]);

  // Handle job -> contact prefill via hash params (#/applications?tab=outreach&jobId=...&company=...&role=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = parseRouteParamsFromHash(window.location.hash);
    if (params.jobId || params.company) {
      setEditingContact({
        jobId: params.jobId || '',
        canonicalJobId: params.jobId || '',
        company: params.company || '',
        role: params.role || '',
        jobUrl: params.jobUrl || '',
        discoverySource: 'Jobs Finder',
        source: 'Jobs Finder',
        relationshipContext: 'Employee'
      });
      if (params.company) setTplCompany(params.company);
      if (params.role) setTplTeam(params.role);
      if (params.jobId) setSelectedJobIdForMatches(params.jobId);
    }
  }, []);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (stageFilter !== 'all' && c.stage !== stageFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.company} ${c.role} ${c.contactType} ${c.relationshipContext || ''} ${c.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [contacts, search, stageFilter]);

  const followUpsDue = useMemo(
    () =>
      contacts.filter((c) => {
        const dt = c.nextFollowUpAt || c.followUpDate;
        return dt && dt <= todayIso && c.stage !== 'Closed' && c.stage !== 'No Response';
      }),
    [contacts, todayIso]
  );

  const selectedJob = selectedJobIdForMatches ? jobsById.get(selectedJobIdForMatches) || null : null;

  const companySuggestions = useMemo(() => {
    if (!selectedJob) return null;
    const targetCo = String(selectedJob.company || '').trim().toLowerCase();
    if (!targetCo || /^(company not identified|unknown)/i.test(targetCo)) {
      return { exactCompany: [], kiitAlumni: [], existingConnections: [], recruitersOrManagers: [] };
    }
    const atCompany = contacts.filter(
      (c) => String(c.company || '').trim().toLowerCase() === targetCo
    );
    return {
      exactCompany: atCompany,
      kiitAlumni: atCompany.filter(
        (c) =>
          c.contactType === 'KIIT alumni' ||
          /\bkiit\b/i.test(String(c.educationAffiliation || ''))
      ),
      existingConnections: atCompany.filter(
        (c) =>
          c.contactType === 'Existing LinkedIn connection' ||
          c.relationshipContext === 'Existing LinkedIn connection'
      ),
      recruitersOrManagers: atCompany.filter((c) =>
        ['Recruiter', 'Hiring manager', 'Founder'].includes(c.contactType)
      )
    };
  }, [selectedJob, contacts]);

  const liPreview = useMemo(() => {
    if (liMatrix.length <= liHeaderIdx + 1) return null;
    return buildLinkedInContactsPreview(liMatrix, liMapping, contacts, liHeaderIdx);
  }, [liMatrix, liHeaderIdx, liMapping, contacts]);

  const handleLoadLinkedInCsvText = (text) => {
    const matrix = parseCsvMatrix(text);
    const headerIdx = findLinkedInHeaderRowIndex(matrix);
    setLiMatrix(matrix);
    setLiHeaderIdx(headerIdx);
    setIncludePossibleMatches({});
    if (matrix.length > headerIdx) {
      setLiMapping(inferLinkedInColumnMapping(matrix[headerIdx]));
    }
  };

  const handleLinkedInFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => handleLoadLinkedInCsvText(String(ev.target?.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmLinkedInImport = () => {
    if (!liPreview) return;
    const rowsToImport = liPreview.rows.filter(
      (r) =>
        r.valid &&
        !r.isDuplicate &&
        (!r.isPossibleNameCompanyMatch || Boolean(includePossibleMatches[r.rowNumber]))
    );
    if (rowsToImport.length === 0) {
      addToast('No new non-duplicate contacts selected for import', 'warning');
      return;
    }

    mutateState((draft) => {
      if (!Array.isArray(draft.outreach)) draft.outreach = [];
      rowsToImport.forEach((row, idx) => {
        draft.outreach.unshift({
          id: `out-li-${Date.now()}-${idx}`,
          name: row.record.name,
          company: row.record.company,
          role: row.record.role || '',
          linkedinUrl: row.record.linkedinUrl || '',
          contactType: 'Existing LinkedIn connection',
          relationshipContext: 'Existing LinkedIn connection',
          discoverySource: 'LinkedIn Connections CSV',
          source: 'LinkedIn Connections CSV',
          dateContacted: '',
          lastContactedAt: '',
          nextFollowUpAt: '',
          followUpDate: '',
          stage: 'Identified',
          educationAffiliation: row.record.educationAffiliation || '',
          researchNeeded: true,
          message: '',
          messageDraft: '',
          response: '',
          notes: row.record.connectedOn ? `Connected on ${row.record.connectedOn}` : ''
        });
      });
    });

    addToast(
      `Imported ${rowsToImport.length} LinkedIn contact(s) (${liPreview.duplicateCount} duplicate URLs skipped, existing records preserved) ✓`,
      'success'
    );
    setShowLinkedInImport(false);
    setLiMatrix([]);
    setIncludePossibleMatches({});
  };

  const renderedMessage = useMemo(() => {
    return tplText
      .replace(/\[Name\]/g, tplName.trim() || '[Name]')
      .replace(/\[role\]/g, tplRole.trim() || '[role]')
      .replace(/\[company\]/g, tplCompany.trim() || '[company]')
      .replace(/\[specific project or relevant experience\]/g, tplProject.trim() || '[specific project or relevant experience]')
      .replace(/\[team\/product\/role\]/g, tplTeam.trim() || '[team/product/role]')
      .replace(/\[verified context\]/g, tplVerifiedContext.trim() || '[verified context — fill only confirmed details]');
  }, [tplText, tplName, tplRole, tplCompany, tplProject, tplTeam, tplVerifiedContext]);

  const handleCopyTemplate = async () => {
    if (!tplProject.trim() || !tplTeam.trim()) {
      addToast('Fill in both project/experience and team/product/role before copying', 'warning');
      return;
    }
    if (
      (draftVariant === 'technical_employee' || draftVariant === 'founder_hm') &&
      renderedMessage.includes('[verified context')
    ) {
      addToast('Fill in verified public context (or remove the placeholder) — never claim unread posts', 'warning');
      return;
    }
    try {
      await navigator.clipboard.writeText(renderedMessage);
      addToast('Personalised outreach message copied ✓', 'success');
    } catch {
      addToast('Clipboard unavailable — copy manually from preview box', 'warning');
    }
  };

  const handleSaveContact = (e) => {
    e.preventDefault();
    const form = e.target;
    const name = form.name.value.trim();
    const company = form.company.value.trim();
    if (!name || !company) {
      addToast('Contact name and company are required', 'warning');
      return;
    }

    const selectedLinkedJobId = form.jobId?.value || '';
    const linkedJobObj = selectedLinkedJobId ? jobsById.get(selectedLinkedJobId) : null;
    const followUpVal = form.followUpDate.value;
    const dateContactedVal = form.dateContacted.value;
    const msgVal = form.message.value.trim();

    const record = {
      name,
      company,
      role: form.role.value.trim(),
      linkedinUrl: form.linkedinUrl.value.trim(),
      contactType: form.contactType.value,
      relationshipContext: form.relationshipContext?.value || form.contactType.value,
      discoverySource: form.discoverySource?.value.trim() || form.source.value.trim(),
      source: form.source.value.trim(),
      jobId: selectedLinkedJobId,
      canonicalJobId: linkedJobObj?.canonical_job_id || selectedLinkedJobId,
      jobUrl: form.jobUrl?.value.trim() || linkedJobObj?.officialApplicationUrl || linkedJobObj?.sourceUrl || '',
      dateContacted: dateContactedVal,
      lastContactedAt: dateContactedVal,
      stage: form.stage.value,
      followUpDate: followUpVal,
      nextFollowUpAt: followUpVal,
      message: msgVal,
      messageDraft: form.messageDraft?.value.trim() || editingContact.messageDraft || '',
      researchNeeded: Boolean(form.researchNeeded?.checked),
      educationAffiliation: form.educationAffiliation?.value.trim() || '',
      response: form.response.value.trim(),
      notes: form.notes.value.trim()
    };

    mutateState((draft) => {
      if (!Array.isArray(draft.outreach)) draft.outreach = [];
      if (editingContact.id) {
        const target = draft.outreach.find((x) => x.id === editingContact.id);
        if (target) Object.assign(target, record);
      } else {
        draft.outreach.unshift({
          id: `out-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ...record
        });
      }
    });

    setEditingContact(null);
    addToast('Outreach contact saved ✓', 'success');
  };

  return (
    <div className="mvp-page">
      <div className="card">
        <div className="card-header-row">
          <div>
            <h2>Outreach &amp; Referrals</h2>
            <p className="mvp-muted-note">
              Track meaningful conversations with KIIT alumni, employees, recruiters, and hiring managers. Drafts only — never send automated DMs or connection requests.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-sm" onClick={() => setEditingContact({})}>
              + Add Contact
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowLinkedInImport((p) => !p)}
              data-testid="toggle-linkedin-csv-btn"
            >
              {showLinkedInImport ? 'Close LinkedIn CSV' : 'Import LinkedIn CSV'}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() =>
                downloadTextFile(
                  `outreach-${todayIso}.csv`,
                  serializeOutreachToCsv(contacts),
                  'text/csv;charset=utf-8'
                )
              }
            >
              Export Outreach CSV
            </button>
          </div>
        </div>

        <div className="mvp-filters-row" style={{ marginTop: '12px' }}>
          <input
            type="search"
            placeholder="Search contact, company, role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
            <option value="all">All Stages ({contacts.length})</option>
            {OUTREACH_STAGES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>
      </div>

      {followUpsDue.length > 0 && (
        <div className="mvp-banner mvp-banner-info" data-testid="outreach-followups-banner">
          <div>
            <strong>Outreach follow-ups due ({followUpsDue.length}):</strong>{' '}
            {followUpsDue.map((c) => `${c.name} @ ${c.company} (${c.nextFollowUpAt || c.followUpDate})`).join(', ')}
          </div>
        </div>
      )}

      {/* LINKEDIN CONNECTIONS CSV IMPORT (§9.3) */}
      {showLinkedInImport && (
        <div className="card" data-testid="linkedin-csv-import-panel">
          <h3>Import Your LinkedIn Connections CSV (Preview &amp; Safe Dedup)</h3>
          <p className="mvp-muted-note">
            Upload or paste your own LinkedIn <code>Connections.csv</code> export. Only rows present in your CSV are analysed — no LinkedIn scraping or cookies. Duplicate profile URLs are skipped and existing stages/notes are never overwritten.
          </p>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '8px', alignItems: 'center' }}>
            <input type="file" accept=".csv,text/csv" onChange={handleLinkedInFileUpload} data-testid="linkedin-csv-file-input" />
            <span className="mvp-muted-note">Or paste CSV below:</span>
          </div>
          <textarea
            rows={4}
            style={{ width: '100%', marginTop: '8px' }}
            placeholder={'First Name,Last Name,URL,Company,Position,Connected On\nRiya,Sharma,https://www.linkedin.com/in/riyasharma,Razorpay,Data Analyst,01 Dec 2026'}
            onChange={(e) => handleLoadLinkedInCsvText(e.target.value)}
            data-testid="linkedin-csv-textarea"
          />

          {liMatrix.length > liHeaderIdx && (
            <div style={{ marginTop: '10px' }}>
              <strong>Map Detected Columns</strong>
              <div className="mvp-form-grid" style={{ marginTop: '6px' }}>
                {['firstName', 'lastName', 'fullName', 'company', 'position', 'profileUrl', 'connectedOn', 'education'].map((field) => (
                  <label key={field} className="mvp-field">
                    <span>{field}</span>
                    <select
                      value={liMapping[field] ?? ''}
                      onChange={(e) =>
                        setLiMapping((prev) => ({
                          ...prev,
                          [field]: e.target.value === '' ? undefined : Number(e.target.value)
                        }))
                      }
                    >
                      <option value="">-- unmapped --</option>
                      {(liMatrix[liHeaderIdx] || []).map((header, idx) => (
                        <option key={idx} value={idx}>{header}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}

          {liPreview && (
            <div style={{ marginTop: '12px' }} data-testid="linkedin-csv-preview">
              <div className="mvp-muted-note">
                Preview: <strong>{liPreview.rows.length}</strong> rows · New: <strong>{liPreview.newCount}</strong> ·
                Duplicate URLs skipped: <strong>{liPreview.duplicateCount}</strong> ·
                Name+Company matches (review): <strong>{liPreview.reviewCount}</strong> ·
                Errors: <strong>{liPreview.errorCount}</strong>
              </div>
              <div className="mvp-table-wrap" style={{ marginTop: '8px' }}>
                <table className="mvp-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Name</th>
                      <th>Company</th>
                      <th>Position</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liPreview.rows.slice(0, 25).map((r) => (
                      <tr key={r.rowNumber}>
                        <td>{r.rowNumber}</td>
                        <td>{r.record.name || '—'}</td>
                        <td>{r.record.company || '—'}</td>
                        <td>{r.record.role || '—'}</td>
                        <td>
                          {!r.valid ? (
                            <span className="mvp-badge mvp-badge-not_eligible">{r.errors.join('; ')}</span>
                          ) : r.isDuplicate ? (
                            <span className="mvp-badge mvp-badge-warn">Duplicate URL (will skip)</span>
                          ) : r.isPossibleNameCompanyMatch ? (
                            <label className="mvp-check-row" style={{ fontSize: '11.5px' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(includePossibleMatches[r.rowNumber])}
                                onChange={(e) =>
                                  setIncludePossibleMatches((p) => ({ ...p, [r.rowNumber]: e.target.checked }))
                                }
                              />
                              <span>Name+Company match — import anyway?</span>
                            </label>
                          ) : (
                            <span className="mvp-badge mvp-badge-likely_eligible">New</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: '10px' }}
                onClick={handleConfirmLinkedInImport}
                data-testid="confirm-linkedin-csv-import-btn"
              >
                Confirm &amp; Import Contacts
              </button>
            </div>
          )}
        </div>
      )}

      {/* COMPANY MATCH SUGGESTIONS (§9.4) */}
      {jobs.length > 0 && (
        <div className="card" data-testid="outreach-company-matches">
          <div className="card-header-row">
            <div>
              <h3 style={{ margin: 0 }}>Company Match Suggestions</h3>
              <p className="mvp-muted-note">
                Matches imported or entered contacts against a selected job&apos;s company. Education or role seniority is never inferred.
              </p>
            </div>
            <select
              aria-label="Select job to find matching contacts"
              value={selectedJobIdForMatches}
              onChange={(e) => setSelectedJobIdForMatches(e.target.value)}
            >
              <option value="">-- Select a tracked job --</option>
              {jobs.slice(0, 50).map((j) => (
                <option key={j.id} value={j.id}>{j.company} — {j.title}</option>
              ))}
            </select>
          </div>

          {selectedJob && companySuggestions && (
            <div style={{ marginTop: '10px' }}>
              {companySuggestions.exactCompany.length === 0 ? (
                <div className="mvp-muted-note">
                  No contacts at <strong>{selectedJob.company}</strong> in your Outreach list yet. Use{' '}
                  <button
                    type="button"
                    className="mvp-link-btn"
                    onClick={() =>
                      setEditingContact({
                        jobId: selectedJob.canonical_job_id || selectedJob.id,
                        canonicalJobId: selectedJob.canonical_job_id || selectedJob.id,
                        company: selectedJob.company,
                        role: selectedJob.title,
                        jobUrl: selectedJob.officialApplicationUrl || selectedJob.sourceUrl || '',
                        discoverySource: 'Company match',
                        source: 'Manual',
                        relationshipContext: 'Employee',
                        researchNeeded: true
                      })
                    }
                  >
                    + Add contact for {selectedJob.company}
                  </button>
                  .
                </div>
              ) : (
                <div className="mvp-stack">
                  <div className="mvp-muted-note" style={{ fontSize: '12px' }}>
                    Exact company matches: <strong>{companySuggestions.exactCompany.length}</strong> ·{' '}
                    Verified KIIT alumni: <strong>{companySuggestions.kiitAlumni.length}</strong> ·{' '}
                    Existing connections: <strong>{companySuggestions.existingConnections.length}</strong> ·{' '}
                    Recruiters / Hiring managers: <strong>{companySuggestions.recruitersOrManagers.length}</strong>
                  </div>
                  {companySuggestions.exactCompany.map((m) => (
                    <div key={`sug-${m.id}`} className="mvp-checkpoint-card" style={{ padding: '8px 12px' }}>
                      <div className="mvp-job-top">
                        <div>
                          <strong>{m.name}</strong> ({m.role || 'Role unverified'}) ·{' '}
                          <span className="mvp-badge mvp-badge-neutral">{m.contactType}</span>{' '}
                          {m.researchNeeded && <span className="mvp-badge mvp-badge-warn">Research needed</span>}
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => {
                            setTplName(m.name);
                            setTplRole(m.role || '');
                            setTplCompany(m.company);
                            setTplTeam(selectedJob.title || '');
                          }}
                        >
                          Use in Draft Composer
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* §12 / §9.5 OBSERVABLE-CONTEXT TEMPLATE COMPOSER */}
      <div className="card">
        <h3>Personalised Referral Message Composer</h3>
        <p className="mvp-muted-note">
          Uses only observable professional context you supply (never invented mutual connections or unread posts). Fill <strong>specific project/experience</strong> and <strong>team/product/role</strong> before copying.
        </p>
        <div className="mvp-form-grid" style={{ marginTop: '8px' }}>
          <select
            aria-label="Draft variant"
            value={draftVariant}
            onChange={(e) => {
              const key = e.target.value;
              setDraftVariant(key);
              if (DRAFT_VARIANTS[key]) setTplText(DRAFT_VARIANTS[key].template);
            }}
          >
            {Object.entries(DRAFT_VARIANTS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <input placeholder="Contact Name" value={tplName} onChange={(e) => setTplName(e.target.value)} />
          <input placeholder="Their Role" value={tplRole} onChange={(e) => setTplRole(e.target.value)} />
          <input placeholder="Company" value={tplCompany} onChange={(e) => setTplCompany(e.target.value)} />
          <input
            placeholder="Specific project or experience *"
            value={tplProject}
            onChange={(e) => setTplProject(e.target.value)}
          />
          <input
            placeholder="Team / product / role *"
            value={tplTeam}
            onChange={(e) => setTplTeam(e.target.value)}
          />
          <input
            placeholder="Verified public context (optional)"
            value={tplVerifiedContext}
            onChange={(e) => setTplVerifiedContext(e.target.value)}
          />
        </div>
        <textarea
          rows={3}
          style={{ width: '100%', marginTop: '8px' }}
          value={tplText}
          onChange={(e) => setTplText(e.target.value)}
        />
        <div className="mvp-elig-box" style={{ marginTop: '8px' }}>
          <strong>Preview:</strong> {renderedMessage}
        </div>
        <button className="btn btn-primary btn-xs" style={{ marginTop: '8px' }} onClick={handleCopyTemplate}>
          Copy Personalised Message
        </button>
      </div>

      {/* ADD / EDIT CONTACT FORM */}
      {editingContact && (
        <form onSubmit={handleSaveContact} className="card" data-testid="outreach-form">
          <h3>{editingContact.id ? 'Edit Outreach Contact' : 'Add Outreach Contact'}</h3>
          <div className="mvp-form-grid">
            <label className="mvp-field">
              <span>Name *</span>
              <input name="name" defaultValue={editingContact.name || ''} required />
            </label>
            <label className="mvp-field">
              <span>Company *</span>
              <input name="company" defaultValue={editingContact.company || ''} required />
            </label>
            <label className="mvp-field">
              <span>Role</span>
              <input name="role" defaultValue={editingContact.role || ''} />
            </label>
            <label className="mvp-field">
              <span>LinkedIn / Post URL</span>
              <input name="linkedinUrl" defaultValue={editingContact.linkedinUrl || ''} />
            </label>
            <label className="mvp-field">
              <span>Contact Type</span>
              <select name="contactType" defaultValue={editingContact.contactType || 'KIIT alumni'}>
                {CONTACT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Relationship Context</span>
              <select name="relationshipContext" defaultValue={editingContact.relationshipContext || editingContact.contactType || 'KIIT alumni'}>
                {CONTACT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Stage</span>
              <select name="stage" defaultValue={editingContact.stage || 'Identified'}>
                {OUTREACH_STAGES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Linked Job (optional)</span>
              <select name="jobId" defaultValue={editingContact.canonicalJobId || editingContact.jobId || ''}>
                <option value="">-- Not linked to a specific job --</option>
                {jobs.map((j) => (
                  <option key={j.canonical_job_id || j.id} value={j.canonical_job_id || j.id}>
                    {j.company} — {j.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Linked Job URL (optional)</span>
              <input name="jobUrl" defaultValue={editingContact.jobUrl || ''} />
            </label>
            <label className="mvp-field">
              <span>Discovery Source</span>
              <input name="discoverySource" defaultValue={editingContact.discoverySource || editingContact.source || 'LinkedIn'} />
            </label>
            <label className="mvp-field">
              <span>Source</span>
              <input name="source" defaultValue={editingContact.source || 'LinkedIn'} />
            </label>
            <label className="mvp-field">
              <span>Explicit Education Affiliation (optional)</span>
              <input name="educationAffiliation" placeholder="e.g. KIIT University (only if verified)" defaultValue={editingContact.educationAffiliation || ''} />
            </label>
            <label className="mvp-field">
              <span>Date Contacted</span>
              <input name="dateContacted" type="date" defaultValue={editingContact.dateContacted || todayIso} />
            </label>
            <label className="mvp-field">
              <span>Next Follow-up Date</span>
              <input name="followUpDate" type="date" defaultValue={editingContact.nextFollowUpAt || editingContact.followUpDate || ''} />
            </label>
          </div>
          <label className="mvp-check-row" style={{ marginTop: '8px' }}>
            <input name="researchNeeded" type="checkbox" defaultChecked={Boolean(editingContact.researchNeeded)} />
            <span>Research needed (unconfirmed role / hiring authority)</span>
          </label>
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Draft Message (not auto-sent)</span>
            <textarea name="messageDraft" rows={2} defaultValue={editingContact.messageDraft || ''} />
          </label>
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Message Sent</span>
            <textarea name="message" rows={2} defaultValue={editingContact.message || ''} />
          </label>
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Response</span>
            <input name="response" defaultValue={editingContact.response || ''} />
          </label>
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Notes</span>
            <input name="notes" defaultValue={editingContact.notes || ''} />
          </label>
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button type="submit" className="btn btn-primary btn-sm">Save Contact</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingContact(null)}>Cancel</button>
          </div>
        </form>
      )}

      {/* CONTACTS LIST */}
      {filteredContacts.length === 0 ? (
        <div className="card mvp-empty">
          No outreach contacts yet. Click <strong>+ Add Contact</strong> to log your first real outreach conversation or import your LinkedIn connections CSV.
        </div>
      ) : (
        <div className="mvp-stack">
          {filteredContacts.map((contact) => {
            const linkedJob =
              jobsById.get(contact.canonicalJobId || contact.jobId) || null;
            return (
              <div key={contact.id} className="card" data-testid={`outreach-item-${contact.id}`}>
                <div className="mvp-job-top">
                  <div>
                    <div className="mvp-job-title-row">
                      <strong>{contact.name}</strong>
                      <span className="mvp-company-pill">{contact.company}</span>
                      <span className="mvp-badge mvp-badge-neutral">{contact.contactType}</span>
                      {contact.relationshipContext && contact.relationshipContext !== contact.contactType && (
                        <span className="mvp-badge mvp-badge-neutral">{contact.relationshipContext}</span>
                      )}
                      {contact.researchNeeded && (
                        <span className="mvp-badge mvp-badge-warn">Research needed</span>
                      )}
                    </div>
                    <div className="mvp-muted-note">
                      {contact.role ? `${contact.role} · ` : ''}Contacted: {contact.dateContacted || contact.lastContactedAt || '—'} ·
                      Follow-up: {contact.nextFollowUpAt || contact.followUpDate || '—'} · Source: {contact.discoverySource || contact.source || '—'}
                    </div>
                    {linkedJob && (
                      <div className="mvp-muted-note" style={{ fontSize: '12px', marginTop: '3px' }}>
                        Linked job: <strong>{linkedJob.title}</strong> ({linkedJob.company})
                      </div>
                    )}
                    {contact.response && (
                      <div className="mvp-muted-note">Response: {contact.response}</div>
                    )}
                  </div>
                  <div className="mvp-job-actions">
                    {linkedJob && onNavigate && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => onNavigate('jobs', { jobId: linkedJob.id })}
                        data-testid={`open-linked-job-${contact.id}`}
                      >
                        Open Linked Job →
                      </button>
                    )}
                    {isSafeHttpUrl(contact.linkedinUrl) && (
                      <a className="btn btn-ghost btn-xs" href={contact.linkedinUrl} target="_blank" rel="noreferrer">
                        Profile
                      </a>
                    )}
                    <select
                      aria-label={`Stage for ${contact.name}`}
                      value={contact.stage}
                      onChange={(e) =>
                        mutateState((draft) => {
                          const target = draft.outreach.find((x) => x.id === contact.id);
                          if (target) target.stage = e.target.value;
                        })
                      }
                    >
                      {OUTREACH_STAGES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    <button className="btn btn-ghost btn-xs" onClick={() => setEditingContact(contact)}>Edit</button>
                    <button
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        mutateState((draft) => {
                          draft.outreach = draft.outreach.filter((x) => x.id !== contact.id);
                        })
                      }
                    >
                      Remove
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
