export const DEFAULT_ROUTE = 'today';

export const PRIMARY_ROUTES = [
  {
    id: 'today',
    label: 'Today',
    gate: 'Placement Coach',
    description: 'Daily operating dashboard, weekly targets, and cross-gate next actions.'
  },
  {
    id: 'jobs',
    label: 'Jobs',
    gate: 'Gate 1 · Opportunity Intelligence',
    description: 'Job discovery, manual/URL capture, eligibility classification, and ATS feeds.'
  },
  {
    id: 'applications',
    label: 'Applications',
    gate: 'Gate 4 · Placement Execution',
    description: 'Application pipeline, follow-ups, interviews, and offer comparison.'
  },
  {
    id: 'dsa',
    label: 'DSA',
    gate: 'Gate 2 · Learning & Interview Prep',
    description: 'Canonical DSA problems, attempt history, pattern health, and spaced revisions.'
  },
  {
    id: 'learning',
    label: 'Learning',
    gate: 'Gate 2 · Learning & Interview Prep',
    description: 'Beginner-first roadmap, verified resources, and playlist video progress.'
  },
  {
    id: 'projects',
    label: 'Projects',
    gate: 'Gate 3 · Projects, Portfolio & Credentials',
    description: 'Project inventory, portfolio-readiness checklist, and credentials.'
  },
  {
    id: 'connections',
    label: 'Connections',
    gate: 'Gate 1 & 4 · Source Health',
    description: 'Source health, ATS feeds, manual capture channels, and backup status.'
  }
];

export const SECONDARY_ROUTES = [
  {
    id: 'outreach',
    label: 'Outreach',
    gate: 'Gate 4 · Lightweight Outreach',
    description: 'Manual alumni and referral outreach tracker.'
  },
  {
    id: 'preparation',
    label: 'Preparation',
    gate: 'Gate 2 · Quick Study Log',
    description: 'Study timer, quick DSA log, study tasks, and minimum-day actions.'
  },
  {
    id: 'opportunities',
    label: 'Opportunities',
    gate: 'Gate 1 · Events & Hackathons',
    description: 'Verified hackathons, competitions, and calendar export.'
  },
  {
    id: 'settings',
    label: 'Settings',
    gate: 'System · Profile & Backups',
    description: 'Candidate profile settings, JSON export/restore, and storage diagnostics.'
  }
];

export const ALL_ROUTES = [...PRIMARY_ROUTES, ...SECONDARY_ROUTES];

const ROUTE_MAP = new Map(ALL_ROUTES.map((r) => [r.id, r]));

export function getRouteMeta(routeId) {
  return ROUTE_MAP.get(routeId) || ROUTE_MAP.get(DEFAULT_ROUTE);
}

export function formatRouteHash(routeId, params = null) {
  const validId = ROUTE_MAP.has(routeId) ? routeId : DEFAULT_ROUTE;
  if (params && typeof params === 'object') {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const queryStr = qs.toString();
    return queryStr ? `#/${validId}?${queryStr}` : `#/${validId}`;
  }
  return `#/${validId}`;
}

export function parseRouteParamsFromHash(hash = '') {
  const raw = String(hash || '');
  const qIdx = raw.indexOf('?');
  if (qIdx === -1) return {};
  const qs = new URLSearchParams(raw.slice(qIdx + 1));
  const out = {};
  for (const [k, v] of qs.entries()) {
    out[k] = v;
  }
  return out;
}

export function parseRouteFromHash(hash = '') {
  const raw = String(hash || '').trim();
  if (!raw || raw === '#' || raw === '#/') {
    return { routeId: DEFAULT_ROUTE, isUnknown: false, requestedSegment: '' };
  }

  const normalized = raw.replace(/^#\/?/, '').split(/[/?]/)[0].trim().toLowerCase();
  if (!normalized) {
    return { routeId: DEFAULT_ROUTE, isUnknown: false, requestedSegment: '' };
  }

  if (ROUTE_MAP.has(normalized)) {
    return { routeId: normalized, isUnknown: false, requestedSegment: normalized };
  }

  return { routeId: DEFAULT_ROUTE, isUnknown: true, requestedSegment: normalized };
}
