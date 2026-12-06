export const DEFAULT_ROUTE = 'today';

export const PRIMARY_ROUTES = [
  {
    id: 'today',
    label: 'Today',
    section: 'top',
    gate: 'Command Centre',
    description: 'Daily priorities, weekly targets, time allocation, and cross-gate next actions.'
  },
  {
    id: 'jobs',
    label: 'Jobs',
    section: 'career',
    gate: 'Opportunity Intelligence',
    description: 'Top 10 daily shortlist, job discovery, URL/alert capture, and local AI matching.'
  },
  {
    id: 'applications',
    label: 'Applications',
    section: 'career',
    gate: 'Execution & Outreach',
    description: 'Application Kanban pipeline, offers comparison, and outreach/referral contacts.'
  },
  {
    id: 'opportunities',
    label: 'Hackathons & Events',
    section: 'career',
    gate: 'Events & Competitions',
    description: 'Verified hackathons, competitions, and calendar export.'
  },
  {
    id: 'dsa',
    label: 'DSA & SQL',
    section: 'preparation',
    gate: 'Problem Solving',
    description: 'Visual DSA & SQL mind maps, pattern health, spaced revisions, and platform sync.'
  },
  {
    id: 'learning',
    label: 'Learning',
    section: 'preparation',
    gate: 'Skill Building',
    description: 'Active YouTube playlists, 18-subject roadmap, practice hub, and verified resources.'
  },
  {
    id: 'projects',
    label: 'Projects',
    section: 'preparation',
    gate: 'Portfolio & Credentials',
    description: 'GitHub repositories, 12-item portfolio showcase gate, and verified credentials.'
  }
];

export const SECONDARY_ROUTES = [
  {
    id: 'connections',
    label: 'Sources & Connections',
    section: 'system',
    gate: 'Feed Health',
    description: 'ATS board health, company seed registry, and honest channel capabilities.'
  },
  {
    id: 'settings',
    label: 'Settings & Backup',
    section: 'system',
    gate: 'System & Sync',
    description: 'Account sync hub, CV profile, local AI status, and JSON export/restore.'
  }
];

export const ALL_ROUTES = [...PRIMARY_ROUTES, ...SECONDARY_ROUTES];

export const SIDEBAR_SECTIONS = [
  {
    id: 'top',
    label: null,
    items: ALL_ROUTES.filter((r) => r.section === 'top')
  },
  {
    id: 'career',
    label: 'Career',
    items: ALL_ROUTES.filter((r) => r.section === 'career')
  },
  {
    id: 'preparation',
    label: 'Preparation',
    items: ALL_ROUTES.filter((r) => r.section === 'preparation')
  },
  {
    id: 'system',
    label: 'System',
    items: ALL_ROUTES.filter((r) => r.section === 'system')
  }
];

export const ROUTE_ALIASES = {
  outreach: { routeId: 'applications', defaultParams: { tab: 'outreach' } },
  preparation: { routeId: 'today', defaultParams: { panel: 'study' } }
};

const ROUTE_MAP = new Map(ALL_ROUTES.map((r) => [r.id, r]));

export function getRouteMeta(routeId) {
  const aliased = ROUTE_ALIASES[routeId];
  if (aliased) {
    return ROUTE_MAP.get(aliased.routeId) || ROUTE_MAP.get(DEFAULT_ROUTE);
  }
  return ROUTE_MAP.get(routeId) || ROUTE_MAP.get(DEFAULT_ROUTE);
}

export function formatRouteHash(routeId, params = null) {
  const aliased = ROUTE_ALIASES[routeId];
  const validId = aliased ? aliased.routeId : ROUTE_MAP.has(routeId) ? routeId : DEFAULT_ROUTE;
  const mergedParams = {
    ...(aliased ? aliased.defaultParams : {}),
    ...(params && typeof params === 'object' ? params : {})
  };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(mergedParams)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const queryStr = qs.toString();
  return queryStr ? `#/${validId}?${queryStr}` : `#/${validId}`;
}

export function parseRouteParamsFromHash(hash = '') {
  const raw = String(hash || '');
  const qIdx = raw.indexOf('?');
  const qs = qIdx !== -1 ? new URLSearchParams(raw.slice(qIdx + 1)) : new URLSearchParams();
  const out = {};
  for (const [k, v] of qs.entries()) {
    out[k] = v;
  }

  const normalized = raw.replace(/^#\/?/, '').split(/[/?]/)[0].trim().toLowerCase();
  const aliased = ROUTE_ALIASES[normalized];
  if (aliased?.defaultParams) {
    return { ...aliased.defaultParams, ...out };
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

  if (ROUTE_ALIASES[normalized]) {
    return {
      routeId: ROUTE_ALIASES[normalized].routeId,
      isUnknown: false,
      requestedSegment: normalized,
      aliasFrom: normalized
    };
  }

  if (ROUTE_MAP.has(normalized)) {
    return { routeId: normalized, isUnknown: false, requestedSegment: normalized };
  }

  return { routeId: DEFAULT_ROUTE, isUnknown: true, requestedSegment: normalized };
}
