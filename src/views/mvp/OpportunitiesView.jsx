import { useState } from 'react';
import { generateHackathonsIcs } from '../../utils/ics';
import { isHackathonStale } from '../../utils/quality';

export default function OpportunitiesView({ state, mutateState, addToast, downloadTextFile }) {
  const [showAdd, setShowAdd] = useState(false);
  const events = (state.opportunities || []).slice(0, 10);
  const todayIso = new Date().toISOString().slice(0, 10);

  const handleAddEvent = (e) => {
    e.preventDefault();
    const form = e.target;
    const name = form.name.value.trim();
    const official_url = form.official_url.value.trim();
    const status = form.status.value;
    const last_verified = form.last_verified.value;

    if (!name) {
      addToast('Event name is required', 'warning');
      return;
    }
    if (status === 'open' && (!official_url || !last_verified)) {
      addToast('Cannot mark an event "open" without an official URL and verification date', 'warning');
      return;
    }

    const record = {
      id: `opp-${Date.now()}`,
      name,
      official_url,
      eligibility: form.eligibility.value.trim() || 'unknown',
      registration_deadline: form.registration_deadline.value,
      event_date: form.event_date.value,
      status,
      last_verified,
      source_notes: form.source_notes.value.trim()
    };

    mutateState((draft) => {
      draft.opportunities.unshift(record);
    });
    setShowAdd(false);
    addToast('Opportunity saved ✓', 'success');
  };

  const handleExportIcs = () => {
    const ics = generateHackathonsIcs(events);
    if (!ics.includes('BEGIN:VEVENT')) {
      addToast('No verified events with registration deadlines to export', 'warning');
      return;
    }
    downloadTextFile(`opportunities-${todayIso}.ics`, ics, 'text/calendar;charset=utf-8');
    addToast('Calendar .ics exported ✓', 'success');
  };

  return (
    <div className="mvp-page">
      <div className="card">
        <div className="card-header-row">
          <div>
            <h2>Opportunities &amp; Hackathon Deadlines (Minimal Gate 1 List)</h2>
            <p className="mvp-muted-note">
              Shows up to 10 verified upcoming events from `data/hackathons.seed.json` or manual checks. Old unverified listings are never shown as open.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-sm" onClick={() => setShowAdd(!showAdd)}>
              {showAdd ? 'Close Form' : '+ Add Verified Event'}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={handleExportIcs}>
              Export Verified .ics
            </button>
          </div>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleAddEvent} className="card">
          <h3>Add Event / Hackathon</h3>
          <div className="mvp-form-grid">
            <label className="mvp-field">
              <span>Event Name *</span>
              <input name="name" placeholder="e.g. Smart India Hackathon" required />
            </label>
            <label className="mvp-field">
              <span>Official URL</span>
              <input name="official_url" type="url" placeholder="https://..." />
            </label>
            <label className="mvp-field">
              <span>Eligibility</span>
              <input name="eligibility" placeholder="e.g. 2027 B.Tech students" />
            </label>
            <label className="mvp-field">
              <span>Registration Deadline</span>
              <input name="registration_deadline" type="date" />
            </label>
            <label className="mvp-field">
              <span>Event Date</span>
              <input name="event_date" type="date" />
            </label>
            <label className="mvp-field">
              <span>Status</span>
              <select name="status" defaultValue="unknown">
                <option value="unknown">unknown</option>
                <option value="open">open (requires URL + verified date)</option>
                <option value="closed">closed</option>
              </select>
            </label>
            <label className="mvp-field">
              <span>Last Verified Date</span>
              <input name="last_verified" type="date" defaultValue={todayIso} />
            </label>
            <label className="mvp-field">
              <span>Source Notes</span>
              <input name="source_notes" placeholder="Confirmed on official portal" />
            </label>
          </div>
          <button type="submit" className="btn btn-primary btn-sm" style={{ marginTop: '10px' }}>
            Save Event
          </button>
        </form>
      )}

      {events.length === 0 ? (
        <div className="card mvp-empty" data-testid="opportunities-empty-state">
          <h3>No verified upcoming hackathons yet</h3>
          <p className="mvp-muted-note">
            `data/hackathons.seed.json` starts empty rather than pretending stale 2026 events are still open. Check official pages (e.g., SIH, CodeVita, HackWithInfy, Flipkart GRiD, Amazon HackOn) and add verified dates manually above.
          </p>
        </div>
      ) : (
        <div className="mvp-stack">
          {events.map((ev) => {
            const stale = isHackathonStale(ev.last_verified);
            return (
              <div key={ev.id || ev.name} className="card">
                <div className="mvp-job-top">
                  <div>
                    <div className="mvp-job-title-row">
                      <strong>{ev.name}</strong>
                      <span className={`mvp-badge mvp-badge-${ev.status === 'open' ? 'likely_eligible' : 'neutral'}`}>
                        {ev.status}
                      </span>
                      {stale && <span className="mvp-badge mvp-badge-warn">stale (&gt;14d)</span>}
                    </div>
                    <div className="mvp-muted-note">
                      Reg deadline: <strong>{ev.registration_deadline || '—'}</strong> · Event date: {ev.event_date || '—'} ·
                      Eligibility: {ev.eligibility || 'unknown'} · Last verified: {ev.last_verified || 'Never'}
                    </div>
                    {ev.source_notes && <div className="mvp-muted-note">{ev.source_notes}</div>}
                  </div>
                  <div className="mvp-job-actions">
                    {ev.official_url && (
                      <a className="btn btn-ghost btn-xs" href={ev.official_url} target="_blank" rel="noreferrer">
                        Official Page
                      </a>
                    )}
                    <button
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        mutateState((draft) => {
                          draft.opportunities = draft.opportunities.filter((x) => (x.id || x.name) !== (ev.id || ev.name));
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
