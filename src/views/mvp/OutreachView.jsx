import { useMemo, useState } from 'react';
import { serializeOutreachToCsv } from '../../utils/csv';

const CONTACT_TYPES = [
  'KIIT alumni',
  'Employee',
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

export default function OutreachView({ state, mutateState, addToast, downloadTextFile }) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [editingContact, setEditingContact] = useState(null);

  // Template composer (§12 requires project + team filled before copying)
  const [tplName, setTplName] = useState('');
  const [tplRole, setTplRole] = useState('');
  const [tplCompany, setTplCompany] = useState('');
  const [tplProject, setTplProject] = useState('');
  const [tplTeam, setTplTeam] = useState('');
  const [tplText, setTplText] = useState(
    "Hi [Name], I'm a final-year Electronics and Computer Science student at KIIT (2027 batch). I noticed you're working as a [role] at [company]. I've been working on [specific project or relevant experience] and I'm particularly interested in [team/product/role]. Would you be open to a short conversation about your experience there? I'd really appreciate it. No pressure at all if you're busy."
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const contacts = useMemo(() => state.outreach || [], [state.outreach]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (stageFilter !== 'all' && c.stage !== stageFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.company} ${c.role} ${c.contactType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [contacts, search, stageFilter]);

  const renderedMessage = useMemo(() => {
    return tplText
      .replace(/\[Name\]/g, tplName.trim() || '[Name]')
      .replace(/\[role\]/g, tplRole.trim() || '[role]')
      .replace(/\[company\]/g, tplCompany.trim() || '[company]')
      .replace(/\[specific project or relevant experience\]/g, tplProject.trim() || '[specific project or relevant experience]')
      .replace(/\[team\/product\/role\]/g, tplTeam.trim() || '[team/product/role]');
  }, [tplText, tplName, tplRole, tplCompany, tplProject, tplTeam]);

  const handleCopyTemplate = async () => {
    if (!tplProject.trim() || !tplTeam.trim()) {
      addToast('Fill in both project/experience and team/product/role before copying', 'warning');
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

    const record = {
      name,
      company,
      role: form.role.value.trim(),
      linkedinUrl: form.linkedinUrl.value.trim(),
      contactType: form.contactType.value,
      source: form.source.value.trim(),
      dateContacted: form.dateContacted.value,
      stage: form.stage.value,
      followUpDate: form.followUpDate.value,
      message: form.message.value.trim(),
      response: form.response.value.trim(),
      notes: form.notes.value.trim()
    };

    mutateState((draft) => {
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
              Track meaningful conversations with KIIT alumni, employees, recruiters, and hiring managers. Never send automated messages.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-sm" onClick={() => setEditingContact({})}>
              + Add Contact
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

      {/* §12 EDITABLE TEMPLATE */}
      <div className="card">
        <h3>Personalised Referral Message Template</h3>
        <p className="mvp-muted-note">
          You must fill in <strong>specific project/experience</strong> and <strong>team/product/role</strong> before copying.
        </p>
        <div className="mvp-form-grid" style={{ marginTop: '8px' }}>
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
              <span>Stage</span>
              <select name="stage" defaultValue={editingContact.stage || 'Identified'}>
                {OUTREACH_STAGES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Source</span>
              <input name="source" defaultValue={editingContact.source || 'LinkedIn'} />
            </label>
            <label className="mvp-field">
              <span>Date Contacted</span>
              <input name="dateContacted" type="date" defaultValue={editingContact.dateContacted || todayIso} />
            </label>
            <label className="mvp-field">
              <span>Follow-up Date</span>
              <input name="followUpDate" type="date" defaultValue={editingContact.followUpDate || ''} />
            </label>
          </div>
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
          No outreach contacts yet. Click <strong>+ Add Contact</strong> to log your first real outreach conversation.
        </div>
      ) : (
        <div className="mvp-stack">
          {filteredContacts.map((contact) => (
            <div key={contact.id} className="card" data-testid={`outreach-item-${contact.id}`}>
              <div className="mvp-job-top">
                <div>
                  <div className="mvp-job-title-row">
                    <strong>{contact.name}</strong>
                    <span className="mvp-company-pill">{contact.company}</span>
                    <span className="mvp-badge mvp-badge-neutral">{contact.contactType}</span>
                  </div>
                  <div className="mvp-muted-note">
                    {contact.role ? `${contact.role} · ` : ''}Contacted: {contact.dateContacted || '—'} ·
                    Follow-up: {contact.followUpDate || '—'} · Source: {contact.source || '—'}
                  </div>
                  {contact.response && (
                    <div className="mvp-muted-note">Response: {contact.response}</div>
                  )}
                </div>
                <div className="mvp-job-actions">
                  {contact.linkedinUrl && (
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
          ))}
        </div>
      )}
    </div>
  );
}
