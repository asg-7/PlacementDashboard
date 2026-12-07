import { APPLICATION_STATUSES } from './quality.js';

const STATUS_LOOKUP = new Map(
  APPLICATION_STATUSES.map((s) => [s.toLowerCase(), s])
);

export const APPLICATIONS_CSV_TEMPLATE_HEADERS = [
  'Company',
  'Role',
  'Job URL',
  'Location',
  'Application Date',
  'Status',
  'Source',
  'Follow-up Date',
  'Notes'
];

export const APPLICATIONS_CSV_TEMPLATE =
  APPLICATIONS_CSV_TEMPLATE_HEADERS.join(',') +
  '\n' +
  'Example Corp,Data Analyst,https://example.com/jobs/1,Bengaluru,2026-12-01,Applied,Company Portal,2026-12-08,Tailored resume v2; checked 2027 eligibility\n';

/**
 * Parses CSV text into a 2D array of strings (handles quoted fields & escaped quotes).
 */
export function parseCsvMatrix(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  const clean = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) {
          rows.push(row);
        }
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) {
    rows.push(row);
  }

  return rows;
}

const HEADER_ALIASES = {
  company: ['company', 'company name', 'organization', 'employer'],
  role: ['role', 'title', 'job title', 'position'],
  jobUrl: ['job url', 'url', 'link', 'application url', 'job_url'],
  location: ['location', 'city'],
  dateApplied: ['application date', 'date applied', 'applied date', 'date', 'applied_on'],
  status: ['status', 'stage', 'application status'],
  source: ['source', 'platform', 'application source', 'portal'],
  followUpDate: ['follow-up date', 'followup date', 'follow up date', 'follow_up_date'],
  notes: ['notes', 'note', 'comments']
};

export function inferColumnMapping(headers) {
  const mapping = {};
  headers.forEach((h, idx) => {
    const norm = String(h || '').toLowerCase().trim();
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (mapping[field] === undefined && aliases.includes(norm)) {
        mapping[field] = idx;
      }
    }
  });
  return mapping;
}

export function isValidIsoDate(val) {
  if (!val) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const d = new Date(`${val}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === val;
}

export function normalizeUrlForDup(url) {
  return String(url || '')
    .trim()
    .toLowerCase()
    .replace(/\/+$/, '');
}

export function isDuplicateApplication(candidate, existingApps) {
  const candUrl = normalizeUrlForDup(candidate.jobUrl);
  const candCompany = String(candidate.company || '').trim().toLowerCase();
  const candRole = String(candidate.role || '').trim().toLowerCase();

  return existingApps.some((existing) => {
    const exUrl = normalizeUrlForDup(existing.jobUrl);
    if (candUrl && exUrl && candUrl === exUrl) return true;
    const exCompany = String(existing.company || '').trim().toLowerCase();
    const exRole = String(existing.role || '').trim().toLowerCase();
    return Boolean(candCompany && candRole && candCompany === exCompany && candRole === exRole);
  });
}

/**
 * Validates parsed CSV rows with explicit column mapping against existing applications.
 */
export function buildCsvImportPreview(matrix, mapping, existingApps = []) {
  if (!Array.isArray(matrix) || matrix.length < 2) {
    return { rows: [], validCount: 0, errorCount: 0, duplicateCount: 0 };
  }

  const dataRows = matrix.slice(1);
  const previewRows = [];
  const seenKeys = [];

  dataRows.forEach((cols, index) => {
    const get = (field) => {
      const idx = mapping[field];
      return idx !== undefined && idx !== '' && idx !== null ? String(cols[idx] || '').trim() : '';
    };

    const company = get('company');
    const role = get('role');
    const jobUrl = get('jobUrl');
    const location = get('location');
    const dateApplied = get('dateApplied');
    const rawStatus = get('status') || 'Applied';
    const source = get('source') || 'CSV Import';
    const followUpDate = get('followUpDate');
    const notes = get('notes');

    const errors = [];
    if (!company) errors.push('Missing company');
    if (!role) errors.push('Missing role');

    const normalizedStatus = STATUS_LOOKUP.get(rawStatus.toLowerCase()) || null;
    if (!normalizedStatus) {
      errors.push(`Invalid status "${rawStatus}"`);
    }

    if (dateApplied && !isValidIsoDate(dateApplied)) {
      errors.push(`Invalid application date "${dateApplied}" (use YYYY-MM-DD)`);
    }
    if (followUpDate && !isValidIsoDate(followUpDate)) {
      errors.push(`Invalid follow-up date "${followUpDate}" (use YYYY-MM-DD)`);
    }

    const candidate = {
      company,
      role,
      jobUrl,
      location,
      dateApplied,
      status: normalizedStatus || rawStatus,
      source,
      followUpDate,
      notes
    };

    const dupExisting = isDuplicateApplication(candidate, existingApps);
    const dupInBatch = isDuplicateApplication(candidate, seenKeys);
    const isDuplicate = dupExisting || dupInBatch;
    if (company && role) seenKeys.push(candidate);

    previewRows.push({
      rowNumber: index + 2,
      record: candidate,
      errors,
      isDuplicate,
      valid: errors.length === 0
    });
  });

  return {
    rows: previewRows,
    validCount: previewRows.filter((r) => r.valid).length,
    errorCount: previewRows.filter((r) => !r.valid).length,
    duplicateCount: previewRows.filter((r) => r.isDuplicate).length
  };
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeApplicationsToCsv(applications = []) {
  const headers = [
    'Company',
    'Role',
    'Job URL',
    'Location',
    'Employment Type',
    'Salary Status',
    'Salary Range',
    'Eligibility Result',
    'Verification Level',
    'Status',
    'Date Saved',
    'Date Applied',
    'Deadline',
    'Resume Version',
    'Referral / Contact',
    'Follow-up Date',
    'Next Action',
    'Source',
    'Company Research Note',
    'Notes'
  ];

  const lines = [headers.join(',')];
  for (const a of applications) {
    lines.push(
      [
        a.company,
        a.role,
        a.jobUrl,
        a.location,
        a.employmentType,
        a.salaryStatus,
        a.salaryRange,
        a.eligibilityResult,
        a.verificationLevel,
        a.status,
        a.dateSaved,
        a.dateApplied,
        a.deadline,
        a.resumeVersion,
        a.referralContact,
        a.followUpDate,
        a.nextAction,
        a.source,
        a.companyResearchNote,
        a.notes
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function serializeOutreachToCsv(contacts = []) {
  const headers = [
    'Name',
    'Company',
    'Role',
    'LinkedIn URL',
    'Contact Type',
    'Relationship Context',
    'Linked Job ID',
    'Source',
    'Date Contacted',
    'Stage',
    'Follow-up Date',
    'Response',
    'Message',
    'Notes'
  ];
  const lines = [headers.join(',')];
  for (const c of contacts) {
    lines.push(
      [
        c.name,
        c.company,
        c.role,
        c.linkedinUrl,
        c.contactType,
        c.relationshipContext || '',
        c.canonicalJobId || c.jobId || '',
        c.source,
        c.dateContacted,
        c.stage,
        c.followUpDate || c.nextFollowUpAt || '',
        c.response,
        c.message || c.messageDraft || '',
        c.notes
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function normalizeLinkedInProfileUrl(rawUrl = '') {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  try {
    const parsed = new URL(str);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    return `https://${host}${pathname}`;
  } catch {
    return str.toLowerCase().replace(/\/+$/, '');
  }
}

const LINKEDIN_HEADER_ALIASES = {
  firstName: ['first name', 'firstname', 'first_name'],
  lastName: ['last name', 'lastname', 'last_name'],
  fullName: ['name', 'full name', 'fullname', 'contact name'],
  company: ['company', 'company name', 'organization', 'employer'],
  position: ['position', 'role', 'title', 'job title'],
  profileUrl: ['url', 'profile url', 'linkedin url', 'linkedin', 'profile_url'],
  connectedOn: ['connected on', 'connected_on', 'connected date', 'date connected'],
  education: ['education', 'school', 'university', 'college', 'alumni']
};

export function findLinkedInHeaderRowIndex(matrix = []) {
  if (!Array.isArray(matrix)) return 0;
  for (let i = 0; i < Math.min(matrix.length, 6); i += 1) {
    const rowLower = (matrix[i] || []).map((c) => String(c || '').toLowerCase().trim());
    const hasNameCol =
      rowLower.some((c) => LINKEDIN_HEADER_ALIASES.firstName.includes(c) || LINKEDIN_HEADER_ALIASES.fullName.includes(c));
    const hasCompanyCol = rowLower.some((c) => LINKEDIN_HEADER_ALIASES.company.includes(c));
    if (hasNameCol || hasCompanyCol) return i;
  }
  return 0;
}

export function inferLinkedInColumnMapping(headers = []) {
  const mapping = {};
  headers.forEach((h, idx) => {
    const norm = String(h || '').toLowerCase().trim();
    for (const [field, aliases] of Object.entries(LINKEDIN_HEADER_ALIASES)) {
      if (mapping[field] === undefined && aliases.includes(norm)) {
        mapping[field] = idx;
      }
    }
  });
  return mapping;
}

export function buildLinkedInContactsPreview(matrix = [], mapping = {}, existingContacts = [], headerRowIdx = 0) {
  if (!Array.isArray(matrix) || matrix.length <= headerRowIdx + 1) {
    return { rows: [], newCount: 0, duplicateCount: 0, reviewCount: 0, errorCount: 0 };
  }

  const existingUrlSet = new Set(
    (existingContacts || [])
      .map((c) => normalizeLinkedInProfileUrl(c.linkedinUrl))
      .filter(Boolean)
  );
  const existingNameCoSet = new Set(
    (existingContacts || [])
      .map((c) => `${String(c.name || '').trim().toLowerCase()}::${String(c.company || '').trim().toLowerCase()}`)
      .filter((k) => !k.startsWith('::') && !k.endsWith('::'))
  );

  const seenBatchUrls = new Set();
  const seenBatchNameCo = new Set();
  const dataRows = matrix.slice(headerRowIdx + 1);
  const previewRows = [];

  dataRows.forEach((cols, idx) => {
    const get = (field) => {
      const colIdx = mapping[field];
      return colIdx !== undefined && colIdx !== '' && colIdx !== null ? String(cols[colIdx] || '').trim() : '';
    };

    const fullName = get('fullName') || [get('firstName'), get('lastName')].filter(Boolean).join(' ').trim();
    const company = get('company');
    const position = get('position');
    const profileUrl = get('profileUrl');
    const connectedOn = get('connectedOn');
    const education = get('education');

    const errors = [];
    if (!fullName) errors.push('Missing name');
    if (!company) errors.push('Missing company');

    const normUrl = normalizeLinkedInProfileUrl(profileUrl);
    const nameCoKey = `${fullName.toLowerCase()}::${company.toLowerCase()}`;

    const duplicateByUrl = Boolean(normUrl && (existingUrlSet.has(normUrl) || seenBatchUrls.has(normUrl)));
    const possibleNameCompanyMatch =
      !duplicateByUrl &&
      Boolean(fullName && company && (existingNameCoSet.has(nameCoKey) || seenBatchNameCo.has(nameCoKey)));

    if (normUrl) seenBatchUrls.add(normUrl);
    if (fullName && company) seenBatchNameCo.add(nameCoKey);

    const record = {
      name: fullName,
      company,
      role: position,
      linkedinUrl: profileUrl,
      connectedOn,
      educationAffiliation: education
    };

    previewRows.push({
      rowNumber: headerRowIdx + idx + 2,
      record,
      errors,
      valid: errors.length === 0,
      isDuplicate: duplicateByUrl,
      isPossibleNameCompanyMatch: possibleNameCompanyMatch,
      includeByDefault: errors.length === 0 && !duplicateByUrl && !possibleNameCompanyMatch
    });
  });

  return {
    rows: previewRows,
    newCount: previewRows.filter((r) => r.valid && !r.isDuplicate && !r.isPossibleNameCompanyMatch).length,
    duplicateCount: previewRows.filter((r) => r.isDuplicate).length,
    reviewCount: previewRows.filter((r) => r.isPossibleNameCompanyMatch).length,
    errorCount: previewRows.filter((r) => !r.valid).length
  };
}
