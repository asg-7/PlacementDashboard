import { describe, expect, it } from 'vitest';
import {
  canonicalizeJobUrl,
  deduplicateJobsCanonical,
  findDuplicateMatch
} from '../../src/domain/jobDeduplication';
import {
  computeFreshnessStatus,
  mergeFeedSnapshotIntoState
} from '../../src/domain/jobRefresh';
import { createApplication, createJob } from '../../src/domain/canonicalModel';
import { createInitialState, loadAppStateWithReport, saveAppState } from '../../src/services/dataAccess';

function createMemoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    clear: () => m.clear(),
    get length() {
      return m.size;
    },
    key: (i) => Array.from(m.keys())[i] ?? null
  };
}

describe('Unit 05 — 5-tier duplicate hierarchy & source linking', () => {
  it('matches Tier 1 (exact ATS requisition ID), Tier 2 (external ID), Tier 3 (canonical URL), Tier 4 (company+role+location)', () => {
    const base = createJob({
      company: 'Razorpay',
      title: 'Associate Data Analyst',
      location: 'Bengaluru',
      atsProvider: 'greenhouse',
      requisitionId: 'REQ-700',
      externalJobId: 'gh-700',
      sourceIdentifier: 'greenhouse:700',
      officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/700'
    });

    // Tier 1: Same requisition ID across different URL/title phrasing
    const tier1 = createJob({
      company: 'Razorpay',
      title: 'Associate Data Analyst (Growth)',
      location: 'Bengaluru',
      atsProvider: 'greenhouse',
      requisitionId: 'REQ-700',
      officialApplicationUrl: 'https://razorpay.com/careers/700'
    });
    expect(findDuplicateMatch(tier1, [base]).tier).toBe(1);

    // Tier 2: Exact external job ID
    const tier2 = createJob({
      company: 'Razorpay',
      title: 'Analyst',
      atsProvider: 'greenhouse',
      externalJobId: 'gh-700',
      sourceIdentifier: 'greenhouse:700'
    });
    expect(findDuplicateMatch(tier2, [base]).tier).toBe(2);

    // Tier 3: Canonicalized URL (strips UTM params & trailing slash)
    expect(canonicalizeJobUrl('https://boards.greenhouse.io/razorpay/jobs/700/?utm_source=linkedin&gh_jid=1')).toBe(
      'https://boards.greenhouse.io/razorpay/jobs/700'
    );
    const tier3 = createJob({
      company: 'Razorpay',
      title: 'Different Title',
      officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/700/?utm_source=indeed'
    });
    expect(findDuplicateMatch(tier3, [base]).tier).toBe(3);

    // Tier 4: Company + role + location
    const tier4 = createJob({
      company: 'Razorpay',
      title: 'Associate Data Analyst',
      location: 'Bengaluru',
      officialApplicationUrl: 'https://aggregator.example/rzp-copy'
    });
    expect(findDuplicateMatch(tier4, [base]).tier).toBe(4);
  });

  it('links multiple JobSource records onto one canonical job and flags uncertain Tier 5 similarity for review', () => {
    const j1 = createJob({
      company: 'Groww',
      title: 'Backend Engineer',
      location: 'Bengaluru',
      atsProvider: 'greenhouse',
      requisitionId: 'GRW-11',
      officialApplicationUrl: 'https://boards.greenhouse.io/groww/jobs/11',
      jobDescription:
        'Build scalable backend microservices in Python and Go, design PostgreSQL schemas, optimize REST API latency, write unit tests, collaborate with product teams in Bengaluru.'
    });
    const j2SameReq = createJob({
      company: 'Groww',
      title: 'Backend Engineer',
      location: 'Bengaluru',
      atsProvider: 'greenhouse',
      requisitionId: 'GRW-11',
      sourceType: 'url_capture',
      officialApplicationUrl: 'https://groww.in/careers/backend-11'
    });

    const res = deduplicateJobsCanonical([j1, j2SameReq]);
    expect(res.jobs).toHaveLength(1);
    expect(res.duplicatesLinked).toBe(1);
    expect(res.jobs[0].sources).toHaveLength(2);

    // Tier 5 uncertain similarity (different title/location/url, ~55% overlapping JD tokens)
    const uncertain = createJob({
      company: 'Groww',
      title: 'Platform Developer',
      location: 'Hyderabad',
      officialApplicationUrl: 'https://groww.in/careers/platform-99',
      jobDescription:
        'Build scalable backend microservices in Python and Go, design PostgreSQL schemas, optimize REST API latency, and manage Kubernetes helm charts.'
    });
    const withUncertain = deduplicateJobsCanonical([j1, uncertain]);
    expect(withUncertain.jobs).toHaveLength(2);
    expect(withUncertain.possibleDuplicates).toBe(1);
    expect(withUncertain.jobs[1].duplicateReviewStatus).toBe('possible_duplicate');
  });
});

describe('Unit 05 — Freshness lifecycle, non-destructive merge, partial failure & idempotency', () => {
  it('computes New, Active, Updated, Closing soon, Closed, Expired, Unverified, and Source error statuses', () => {
    const now = new Date('2026-12-05T10:00:00Z');
    expect(computeFreshnessStatus({ sourceType: 'api_fed' }, now, { isNew: true })).toBe('New');
    expect(computeFreshnessStatus({ sourceType: 'api_fed' }, now, { isNew: false })).toBe('Active');
    expect(computeFreshnessStatus({ sourceType: 'api_fed' }, now, { hasChanges: true })).toBe('Updated');
    expect(computeFreshnessStatus({ sourceType: 'api_fed', applicationDeadline: '2026-12-06' }, now)).toBe('Closing soon');
    expect(computeFreshnessStatus({ sourceType: 'api_fed', applicationDeadline: '2026-12-01' }, now)).toBe('Expired');
    expect(computeFreshnessStatus({ sourceType: 'api_fed' }, now, { isClosed: true })).toBe('Closed');
    expect(computeFreshnessStatus({ sourceType: 'api_fed' }, now, { sourceFailed: true })).toBe('Source error');
    expect(computeFreshnessStatus({ sourceType: 'manual_only', verificationLevel: 'unverified' }, now)).toBe('Unverified');
  });

  it('preserves Applied/Saved/Rejected user state, notes, and linked applications across changed descriptions, closures, and reload', () => {
    const storage = createMemoryStorage();
    let state = createInitialState('2026-12-04T00:00:00Z');

    const appliedJob = createJob({
      canonical_job_id: 'job-src-greenhouse-101',
      id: 'job-src-greenhouse-101',
      company: 'Razorpay',
      title: 'Junior Data Analyst',
      location: 'Bengaluru',
      sourceType: 'api_fed',
      sourceIdentifier: 'greenhouse:101',
      officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/101',
      jobDescription: '2027 batch Python and SQL role.',
      applicationStatus: 'Applied',
      saved: true,
      notes: 'Applied with resume v3',
      userTags: ['priority-1'],
      discoveredDate: '2026-12-01T00:00:00Z',
      discovered_date: '2026-12-01T00:00:00Z'
    });
    const rejectedJob = createJob({
      canonical_job_id: 'job-src-lever-202',
      id: 'job-src-lever-202',
      company: 'CRED',
      title: 'Backend Trainee',
      location: 'Bengaluru',
      sourceType: 'api_fed',
      sourceIdentifier: 'lever:202',
      applicationStatus: 'Rejected',
      notes: 'Rejected after OA'
    });
    const app = createApplication({
      id: 'app-rzp-101',
      jobId: appliedJob.canonical_job_id,
      company: 'Razorpay',
      role: 'Junior Data Analyst',
      status: 'Applied',
      dateApplied: '2026-12-02'
    });

    state.jobs = [appliedJob, rejectedJob];
    state.applications = [app];

    // Refresh 1: Razorpay job updated description, CRED job disappeared (closed), Groww adds a new Senior + new entry job
    const feedRun1 = {
      lastSuccessfulRefresh: '2026-12-05T01:30:00Z',
      jobs: [
        {
          company: 'Razorpay',
          title: 'Junior Data Analyst',
          location: 'Bengaluru',
          sourceType: 'api_fed',
          sourceIdentifier: 'greenhouse:101',
          officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/101',
          jobDescription: '2027 batch Python, SQL, and dbt role (updated).',
          postingDate: '2026-12-04'
        },
        {
          company: 'Groww',
          title: 'Data Engineering Intern',
          location: 'Bengaluru',
          sourceType: 'api_fed',
          sourceIdentifier: 'greenhouse:303',
          officialApplicationUrl: 'https://boards.greenhouse.io/groww/jobs/303',
          jobDescription: '2027 batch internship with PPO conversion pathway.'
        },
        {
          company: 'Groww',
          title: 'Senior Principal Architect',
          location: 'Bengaluru',
          sourceType: 'api_fed',
          sourceIdentifier: 'greenhouse:304',
          officialApplicationUrl: 'https://boards.greenhouse.io/groww/jobs/304',
          jobDescription: '8+ years required.'
        }
      ]
    };
    const healthRun1 = {
      sources: [
        { sourceName: 'Razorpay', status: 'healthy' },
        { sourceName: 'CRED', status: 'healthy' },
        { sourceName: 'Groww', status: 'healthy' }
      ]
    };

    const res1 = mergeFeedSnapshotIntoState(state, feedRun1, healthRun1, {
      now: new Date('2026-12-05T01:30:00Z'),
      trigger: 'scheduled_feed'
    });
    state = res1.nextState;

    expect(res1.refreshRun.counts).toMatchObject({
      new: 2,
      updated: 1,
      closedOrExpired: 1,
      ineligibleFiltered: 1,
      failedSources: 0
    });

    const rzpAfter = state.jobs.find((j) => j.canonical_job_id === 'job-src-greenhouse-101');
    expect(rzpAfter.activeStatus).toBe('Updated');
    expect(rzpAfter.applicationStatus).toBe('Applied'); // NEVER reset to New/Discovered
    expect(rzpAfter.notes).toBe('Applied with resume v3');
    expect(rzpAfter.userTags).toEqual(['priority-1']);
    expect(rzpAfter.discovered_date).toBe('2026-12-01T00:00:00Z');
    expect(rzpAfter.posted_date).toBe('2026-12-04');
    expect(rzpAfter.last_confirmed_active_date).toBe('2026-12-05T01:30:00.000Z');

    const credAfter = state.jobs.find((j) => j.canonical_job_id === 'job-src-lever-202');
    expect(credAfter.activeStatus).toBe('Closed'); // Retained in history
    expect(credAfter.applicationStatus).toBe('Rejected'); // Never reset!
    expect(state.applications).toHaveLength(1);

    // Repeat identical refresh -> idempotent (no new jobs, no duplicate records)
    const res2 = mergeFeedSnapshotIntoState(state, feedRun1, healthRun1, {
      now: new Date('2026-12-05T02:00:00Z'),
      trigger: 'manual'
    });
    expect(res2.refreshRun.counts.new).toBe(0);
    expect(res2.refreshRun.counts.updated).toBe(0);
    expect(res2.refreshRun.counts.confirmedActive).toBe(3);
    expect(res2.nextState.jobs).toHaveLength(state.jobs.length);

    // Persist and reload cleanly
    saveAppState(res2.nextState, storage);
    const reloaded = loadAppStateWithReport(storage);
    expect(reloaded.ok).toBe(true);
    expect(reloaded.state.jobs.find((j) => j.canonical_job_id === 'job-src-greenhouse-101').applicationStatus).toBe('Applied');
  });

  it('handles partial source failure safely without marking failed-source jobs Closed', () => {
    const state = createInitialState();
    state.jobs = [
      createJob({
        canonical_job_id: 'job-src-meesho-1',
        company: 'Meesho',
        title: 'Data Analyst',
        sourceType: 'api_fed',
        sourceIdentifier: 'lever:1'
      }),
      createJob({
        canonical_job_id: 'job-src-zeta-1',
        company: 'Zeta',
        title: 'Software Engineer',
        sourceType: 'api_fed',
        sourceIdentifier: 'lever:2'
      })
    ];

    const partialFeed = {
      lastSuccessfulRefresh: '2026-12-05T05:00:00Z',
      jobs: [
        {
          company: 'Meesho',
          title: 'Data Analyst',
          location: 'Bengaluru',
          sourceType: 'api_fed',
          sourceIdentifier: 'lever:1',
          jobDescription: '2027 graduates'
        }
      ]
    };
    const partialHealth = {
      sources: [
        { sourceName: 'Meesho', status: 'healthy' },
        { sourceName: 'Zeta', status: 'error', lastError: 'HTTP 503' }
      ]
    };

    const res = mergeFeedSnapshotIntoState(state, partialFeed, partialHealth, {
      now: new Date('2026-12-05T05:00:00Z')
    });
    expect(res.refreshRun.overallStatus).toBe('partial_failure');
    expect(res.refreshRun.counts.failedSources).toBe(1);
    const zetaJob = res.nextState.jobs.find((j) => j.company === 'Zeta');
    expect(zetaJob.activeStatus).toBe('Source error');
  });
});
