import { shouldShowExportReminder } from '../utils/storage.js';

export const CONNECTION_STATES = {
  CONNECTED: 'Connected and tested',
  PARTIALLY_SUPPORTED: 'Partially supported',
  MANUAL_CAPTURE: 'Manual capture available',
  NOT_CONNECTED: 'Not connected',
  ERROR: 'Error/needs attention'
};

export const CONNECTION_BADGE_MAP = {
  [CONNECTION_STATES.CONNECTED]: 'mvp-badge-likely_eligible',
  [CONNECTION_STATES.PARTIALLY_SUPPORTED]: 'mvp-badge-warn',
  [CONNECTION_STATES.MANUAL_CAPTURE]: 'mvp-badge-unclear',
  [CONNECTION_STATES.NOT_CONNECTED]: 'mvp-badge-neutral',
  [CONNECTION_STATES.ERROR]: 'mvp-badge-not_eligible'
};

function formatShortTimestamp(ts) {
  if (!ts) return 'Never';
  const s = String(ts);
  return s.length >= 16 ? s.slice(0, 16).replace('T', ' ') : s;
}

/**
 * Evaluates real, tested capability and health across every Placement OS integration surface.
 * Never invents connected status or implies private account sync on manual-only portals.
 */
export function buildConnectionsMatrix(
  state = {},
  { sourceHealth = null, failedFetches = null, now = new Date() } = {}
) {
  const sources = Array.isArray(sourceHealth?.sources) ? sourceHealth.sources : [];
  const failures = Array.isArray(failedFetches?.failures) ? failedFetches.failures : [];
  const healthySources = sources.filter(
    (s) => s.status === 'healthy' || s.status === 'low_yield' || s.ok === true
  );
  const errorSources = sources.filter((s) => s.status === 'error' || s.ok === false);

  const latestAtsSuccess =
    healthySources
      .map((s) => s.lastSuccessfulFetch || s.lastAttempt)
      .filter(Boolean)
      .sort()
      .pop() || sourceHealth?.updatedAt || null;

  let atsStatus = CONNECTION_STATES.NOT_CONNECTED;
  if (sources.length > 0 || failures.length > 0) {
    if (healthySources.length > 0 && errorSources.length === 0 && failures.length === 0) {
      atsStatus = CONNECTION_STATES.CONNECTED;
    } else if (healthySources.length > 0) {
      atsStatus = CONNECTION_STATES.PARTIALLY_SUPPORTED;
    } else {
      atsStatus = CONNECTION_STATES.ERROR;
    }
  }

  const latestRun = (state.refreshRuns || [])[0] || null;
  let refreshStatus = CONNECTION_STATES.NOT_CONNECTED;
  if (state.meta?.lastJobRefreshAt || latestRun) {
    if (latestRun?.overallStatus === 'failed') {
      refreshStatus = CONNECTION_STATES.ERROR;
    } else if (latestRun?.overallStatus === 'partial_failure') {
      refreshStatus = CONNECTION_STATES.PARTIALLY_SUPPORTED;
    } else {
      refreshStatus = CONNECTION_STATES.CONNECTED;
    }
  }

  const playlists = state.playlists || [];
  const syncedPlaylists = playlists.filter((p) => p.syncStatus === 'synced');
  const erroredPlaylists = playlists.filter((p) => Boolean(p.sourceError));
  let ytStatus = CONNECTION_STATES.MANUAL_CAPTURE;
  let ytLastError = 'None';
  if (syncedPlaylists.length > 0 && erroredPlaylists.length === 0) {
    ytStatus = CONNECTION_STATES.CONNECTED;
  } else if (erroredPlaylists.length > 0 && syncedPlaylists.length > 0) {
    ytStatus = CONNECTION_STATES.PARTIALLY_SUPPORTED;
    ytLastError = erroredPlaylists[0].sourceError;
  } else if (erroredPlaylists.length > 0) {
    ytStatus = CONNECTION_STATES.ERROR;
    ytLastError = erroredPlaylists[0].sourceError;
  } else if (playlists.length === 0) {
    ytStatus = CONNECTION_STATES.NOT_CONNECTED;
  }

  const backupOverdue = shouldShowExportReminder(state.meta, now, state.userPreferences);
  const backupStatus = !state.meta?.lastExportAt || backupOverdue
    ? CONNECTION_STATES.ERROR
    : CONNECTION_STATES.CONNECTED;

  return [
    {
      id: 'public-ats-feeds',
      sourceName: 'Public ATS Feeds (Greenhouse / Lever / Ashby / SmartRecruiters)',
      capability:
        'Reads permitted public postings JSON endpoints for verified company boards. Does not submit applications.',
      status: atsStatus,
      lastSuccess: formatShortTimestamp(latestAtsSuccess),
      lastError:
        errorSources[0]?.lastError ||
        failures[0]?.error ||
        (errorSources.length > 0 ? `${errorSources.length} source(s) failed` : 'None'),
      userActionFallback: 'Retry Live ATS Refresh or open Jobs -> Source Health & manual paste.',
      actionType: 'retry_live_ats',
      actionLabel: 'Retry Live ATS'
    },
    {
      id: 'scheduled-feed-refresh',
      sourceName: 'Scheduled Daily Refresh & Read-Only Feed (/data/jobs_feed.json)',
      capability:
        'GitHub Actions daily cron merges source facts non-destructively while keeping user notes and Applied status intact.',
      status: refreshStatus,
      lastSuccess: formatShortTimestamp(state.meta?.lastJobRefreshAt || latestRun?.completedAt),
      lastError:
        latestRun?.overallStatus === 'failed'
          ? 'All feed sources failed during last run'
          : latestRun?.counts?.failedSources > 0
            ? `${latestRun.counts.failedSources} source(s) failed in partial refresh`
            : 'None',
      userActionFallback: 'Reload static /data/jobs_feed.json or paste jobs manually.',
      actionType: 'reload_feed',
      actionLabel: 'Reload Feed'
    },
    {
      id: 'serverless-url-intake',
      sourceName: 'Public URL Fetch Helper (/api/fetch-job) & Text Capture',
      capability:
        'Serverless public-URL retrieval + deterministic parser (rejects private IPs & login-walled domains); paste/manual entry always available.',
      status: CONNECTION_STATES.PARTIALLY_SUPPORTED,
      lastSuccess: 'Client parser ready',
      lastError: 'Static local Vite dev returns HTML; serverless endpoint active on Vercel deployment.',
      userActionFallback: 'Use Paste Job Description or Manual Job Creation in Jobs anytime.',
      actionType: 'open_jobs',
      actionLabel: 'Open Jobs Intake'
    },
    {
      id: 'youtube-playlist-metadata',
      sourceName: 'YouTube Public Playlist Metadata & Local Progress',
      capability:
        'Fetches public playlist metadata via server-side YOUTUBE_API_KEY only. Never reads private YouTube watch history; completion uses local checkboxes.',
      status: ytStatus,
      lastSuccess: formatShortTimestamp(syncedPlaylists[0]?.lastSyncedAt),
      lastError: ytLastError,
      userActionFallback: 'Manual playlist URL + local video entry always available in Learning.',
      actionType: 'open_learning',
      actionLabel: 'Open Learning Playlists'
    },
    {
      id: 'job-boards-manual-capture',
      sourceName: 'LinkedIn / Naukri / Internshala / Unstop / Glassdoor & Outreach Profiles',
      capability:
        'Manual URL/description capture and outbound search shortcuts only. Zero private account sync, cookie use, or automated messaging/applying.',
      status: CONNECTION_STATES.MANUAL_CAPTURE,
      lastSuccess: 'Manual workflow active',
      lastError: 'None (platform login scraping intentionally disabled per PRD §5.9)',
      userActionFallback: 'Copy public JD text into Jobs or log manual outreach in Outreach (profile URLs are never live syncs).',
      actionType: 'open_outreach',
      actionLabel: 'Open Outreach Log'
    },
    {
      id: 'local-backup-restore',
      sourceName: 'Local Browser Storage & Versioned JSON Backup/Restore',
      capability:
        'User-downloaded JSON backups with diff preview and non-destructive merge protection. No cloud auto-sync.',
      status: backupStatus,
      lastSuccess: formatShortTimestamp(state.meta?.lastExportAt),
      lastError: !state.meta?.lastExportAt
        ? 'No JSON backup exported yet'
        : backupOverdue
          ? `Backup reminder active (${state.meta?.mutationsSinceLastExport || 0} unsaved mutations or >48h)`
          : 'None',
      userActionFallback: 'Export JSON backup now to safeguard against browser data clear.',
      actionType: 'export_json',
      actionLabel: 'Export JSON Now'
    }
  ];
}

export function buildConnectionCentreGroups(state = {}, options = {}) {
  const baseMatrix = buildConnectionsMatrix(state, options);
  const conns = new Map((state.platformConnections || []).map((c) => [c.provider, c]));
  const cf = conns.get('codeforces');
  const nc = conns.get('neetcode_github_sync');
  const gh = conns.get('github_projects');

  return {
    jobDiscovery: baseMatrix.filter((r) =>
      ['public-ats-feeds', 'scheduled-feed-refresh', 'serverless-url-intake', 'job-boards-manual-capture'].includes(r.id)
    ),
    codingPlatforms: [
      {
        id: 'codeforces',
        name: 'Codeforces',
        capability: 'Official public REST API (user.info, user.status, user.rating; max 1 req/2s).',
        status:
          cf?.status === 'connected'
            ? CONNECTION_STATES.CONNECTED
            : cf?.status === 'error'
              ? CONNECTION_STATES.ERROR
              : CONNECTION_STATES.NOT_CONNECTED,
        lastSuccess: formatShortTimestamp(cf?.lastSuccessAt),
        lastAttempt: formatShortTimestamp(cf?.lastAttemptAt),
        lastError: cf?.lastError || 'None',
        dataTypes: 'Profile, submissions, verdicts, rating history',
        privacyNote: 'Public handle only. Zero passwords or cookies.',
        routeTarget: 'dsa'
      },
      {
        id: 'neetcode_github_sync',
        name: 'NeetCode (via GitHub Sync Repo)',
        capability: 'Reads user-configured public repo (e.g. asg-7/neetcode-submissions) via GitHub API.',
        status: nc?.lastSuccessAt ? CONNECTION_STATES.PARTIALLY_SUPPORTED : CONNECTION_STATES.NOT_CONNECTED,
        lastSuccess: formatShortTimestamp(nc?.lastSuccessAt),
        lastAttempt: formatShortTimestamp(nc?.lastAttemptAt),
        lastError: nc?.lastError || 'None',
        dataTypes: 'Committed solution filenames & languages',
        privacyNote: 'Public GitHub repository only.',
        routeTarget: 'dsa'
      },
      {
        id: 'leetcode',
        name: 'LeetCode',
        capability: 'Manual CSV/JSON import & profile link only. Terms prohibit scraping/crawling.',
        status: CONNECTION_STATES.MANUAL_CAPTURE,
        lastSuccess: 'Manual import available',
        lastAttempt: 'N/A',
        lastError: 'Official personal-submission API not supported',
        dataTypes: 'User-exported CSV/JSON or manual attempt capture',
        privacyNote: 'Never stores passwords or LEETCODE_SESSION cookies.',
        routeTarget: 'dsa'
      },
      {
        id: 'hackerrank',
        name: 'HackerRank',
        capability: 'Manual capture & profile link only. Documented APIs target Work/team admin.',
        status: CONNECTION_STATES.MANUAL_CAPTURE,
        lastSuccess: 'Manual import available',
        lastAttempt: 'N/A',
        lastError: 'No general personal practice-history API verified',
        dataTypes: 'Manual attempt capture',
        privacyNote: 'Profile shortcut only.',
        routeTarget: 'dsa'
      }
    ],
    sqlSources: [
      {
        id: 'sql-first-party',
        name: 'SQL Practice Sources (LeetCode SQL / HackerRank SQL / DataLemur / StrataScratch / SQLBolt)',
        capability: 'First-party SQL Mind Map with manual attempt tracking, dialect templates, and opt-in query notes.',
        status: CONNECTION_STATES.MANUAL_CAPTURE,
        lastSuccess: 'First-party tracker active',
        lastAttempt: 'N/A',
        lastError: 'None (external APIs not assumed)',
        dataTypes: 'Manual SQL problem progress & revision queue',
        privacyNote: 'Stored locally in browser only.',
        routeTarget: 'dsa'
      }
    ],
    learningAndProjects: [
      ...baseMatrix.filter((r) => ['youtube-playlist-metadata', 'local-backup-restore'].includes(r.id)),
      {
        id: 'github-projects-asg7',
        sourceName: 'GitHub Public Repositories (asg-7)',
        capability: 'Reads public repos via GitHub REST API with ETag caching. Preserves user project decisions.',
        status: gh?.status === 'connected' ? CONNECTION_STATES.CONNECTED : gh?.status === 'error' ? CONNECTION_STATES.ERROR : CONNECTION_STATES.NOT_CONNECTED,
        lastSuccess: formatShortTimestamp(gh?.lastSuccessAt),
        lastError: gh?.lastError || 'None',
        userActionFallback: 'Sync public repos in Projects or add manual projects anytime.',
        actionType: 'open_projects',
        actionLabel: 'Open Projects'
      }
    ]
  };
}
