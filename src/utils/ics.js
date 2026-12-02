/**
 * Minimal RFC 5545 .ics calendar export for verified hackathon/opportunity deadlines (§14).
 */

function escapeIcsText(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toIcsDate(isoDate) {
  return String(isoDate || '').replace(/-/g, '').slice(0, 8);
}

/**
 * Generates an .ics string for verified events that have a registration deadline.
 * @param {Array<object>} events
 * @returns {string}
 */
export function generateHackathonsIcs(events = []) {
  const verifiedWithDates = events.filter(
    (ev) => ev && ev.last_verified && ev.registration_deadline && /^\d{4}-\d{2}-\d{2}$/.test(ev.registration_deadline)
  );

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Placement OS 2027//Opportunities//EN',
    'CALSCALE:GREGORIAN'
  ];

  verifiedWithDates.forEach((ev, idx) => {
    const dtStart = toIcsDate(ev.registration_deadline);
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:placement-os-2027-event-${ev.id || idx}-${dtStart}@local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    lines.push(`SUMMARY:${escapeIcsText(`${ev.name} — Registration Deadline`)}`);
    const desc = [
      `Status: ${ev.status || 'unknown'}`,
      ev.eligibility ? `Eligibility: ${ev.eligibility}` : '',
      ev.event_date ? `Event date: ${ev.event_date}` : '',
      ev.official_url ? `URL: ${ev.official_url}` : '',
      ev.last_verified ? `Last verified: ${ev.last_verified}` : '',
      ev.source_notes ? `Notes: ${ev.source_notes}` : ''
    ]
      .filter(Boolean)
      .join('\n');
    lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    if (ev.official_url) {
      lines.push(`URL:${ev.official_url}`);
    }
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
