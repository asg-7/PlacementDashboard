import { describe, expect, it, vi } from 'vitest';
import companiesSeed from '../../data/companies.seed.json';
import {
  COMPANY_SOURCE_STATUSES,
  SUPPORTED_ATS_PROVIDERS,
  fetchCompanySourceWithAdapter,
  runCompanyDiscoveryBatch,
  validateAtsResponseShape
} from '../../src/domain/atsAdapters';

describe('Unit 04 — Company registry schema & truthfulness invariants', () => {
  it('retains 30–50 companies with all required fields and truthful statuses', () => {
    expect(companiesSeed.length).toBeGreaterThanOrEqual(30);
    expect(companiesSeed.length).toBeLessThanOrEqual(50);

    for (const c of companiesSeed) {
      expect(typeof c.company_name).toBe('string');
      expect(c.company_name.trim().length).toBeGreaterThan(0);
      expect(Array.isArray(c.primary_locations)).toBe(true);
      expect(c.primary_locations.length).toBeGreaterThan(0);
      expect(COMPANY_SOURCE_STATUSES).toContain(c.source_status);
      expect(c.last_tested_date).toBeTruthy();

      if (c.source_status === 'verified_active') {
        expect(c.careers_url).toMatch(/^https?:\/\//);
        expect(SUPPORTED_ATS_PROVIDERS).toContain(c.ats_provider);
        expect(typeof c.board_identifier).toBe('string');
        expect(c.board_identifier.trim().length).toBeGreaterThan(0);
      } else {
        // Non-active sources must never pretend to be live ATS feeds
        expect(c.board_identifier).toBeNull();
      }
    }
  });
});

describe('Unit 04 — Mocked ATS adapters, pagination & failure resilience', () => {
  const makeJsonResponse = (body, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body))
  });

  it('normalizes Greenhouse, Lever, Ashby, and paginated SmartRecruiters feeds with provenance', async () => {
    const ghFetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        jobs: [
          {
            id: 'g-101',
            requisition_id: 'REQ-101',
            title: 'Junior Data Analyst',
            location: { name: 'Bengaluru' },
            absolute_url: 'https://boards.greenhouse.io/co/jobs/g-101',
            content: '<p>2027 graduates welcome</p>',
            updated_at: '2026-12-04T00:00:00Z'
          }
        ]
      })
    );
    const ghRes = await fetchCompanySourceWithAdapter(
      { company_name: 'MockGH', ats_provider: 'greenhouse', board_identifier: 'mockgh', source_status: 'verified_active' },
      { fetchImpl: ghFetch }
    );
    expect(ghRes.ok).toBe(true);
    expect(ghRes.sourceStatus).toBe('verified_active');
    expect(ghRes.jobs[0].sources[0].atsProvider).toBe('greenhouse');
    expect(ghRes.jobs[0].sources[0].requisitionId).toBe('REQ-101');

    const lvFetch = vi.fn().mockResolvedValue(
      makeJsonResponse([
        {
          id: 'lv-1',
          text: 'Backend Engineer',
          categories: { location: 'Hyderabad', commitment: 'Full-time' },
          hostedUrl: 'https://jobs.lever.co/mocklv/lv-1',
          descriptionPlain: 'Freshers may apply'
        }
      ])
    );
    const lvRes = await fetchCompanySourceWithAdapter(
      { company_name: 'MockLV', ats_provider: 'lever', board_identifier: 'mocklv', source_status: 'verified_active' },
      { fetchImpl: lvFetch }
    );
    expect(lvRes.ok).toBe(true);
    expect(lvRes.jobs[0].location).toBe('Hyderabad');

    const abFetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        jobs: [
          {
            id: 'ab-1',
            title: 'ML Intern',
            location: 'Bengaluru',
            isRemote: false,
            jobUrl: 'https://jobs.ashbyhq.com/mockab/ab-1',
            descriptionPlain: '2027 batch PPO available'
          }
        ]
      })
    );
    const abRes = await fetchCompanySourceWithAdapter(
      { company_name: 'MockAB', ats_provider: 'ashby', board_identifier: 'mockab', source_status: 'verified_active' },
      { fetchImpl: abFetch }
    );
    expect(abRes.ok).toBe(true);
    expect(abRes.jobs[0].eligibilityResult).toBe('internship_ppo_verified');

    // SmartRecruiters multi-page pagination
    const srFetch = vi
      .fn()
      .mockResolvedValueOnce(
        makeJsonResponse({
          totalFound: 2,
          offset: 0,
          limit: 1,
          content: [{ id: 'sr-1', name: 'Data Engineer', location: { city: 'Bengaluru', country: 'IN' } }]
        })
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          totalFound: 2,
          offset: 1,
          limit: 1,
          content: [{ id: 'sr-2', name: 'QA Engineer', location: { city: 'Hyderabad', country: 'IN' } }]
        })
      );
    const srRes = await fetchCompanySourceWithAdapter(
      { company_name: 'MockSR', ats_provider: 'smartrecruiters', board_identifier: 'mocksr', source_status: 'verified_active' },
      { fetchImpl: srFetch, pageLimit: 1 }
    );
    expect(srRes.ok).toBe(true);
    expect(srFetch).toHaveBeenCalledTimes(2);
    expect(srRes.jobs).toHaveLength(2);
  });

  it('handles empty board, malformed JSON, unexpected HTTP 200 shape, rate limit, timeout, and partial batch failure', async () => {
    const emptyRes = await fetchCompanySourceWithAdapter(
      { company_name: 'EmptyGH', ats_provider: 'greenhouse', board_identifier: 'empty', source_status: 'verified_active' },
      { fetchImpl: vi.fn().mockResolvedValue(makeJsonResponse({ jobs: [] })) }
    );
    expect(emptyRes.ok).toBe(true);
    expect(emptyRes.isEmptyBoard).toBe(true);
    expect(emptyRes.jobs).toHaveLength(0);

    const malformedRes = await fetchCompanySourceWithAdapter(
      { company_name: 'BadJSON', ats_provider: 'lever', board_identifier: 'bad', source_status: 'verified_active' },
      { fetchImpl: vi.fn().mockResolvedValue(makeJsonResponse('<html>not json</html>', 200)) }
    );
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.sourceStatus).toBe('failed');

    // HTTP 200 with unexpected JSON shape must NOT be treated as valid feed
    const badShapeRes = await fetchCompanySourceWithAdapter(
      { company_name: 'BadShape', ats_provider: 'greenhouse', board_identifier: 'badshape', source_status: 'verified_active' },
      { fetchImpl: vi.fn().mockResolvedValue(makeJsonResponse({ status: 'ok', message: 'maintenance' }, 200)) }
    );
    expect(badShapeRes.ok).toBe(false);
    expect(badShapeRes.sourceStatus).toBe('failed');
    expect(validateAtsResponseShape('greenhouse', { status: 'ok' }).valid).toBe(false);

    const rateLimitRes = await fetchCompanySourceWithAdapter(
      { company_name: 'RL', ats_provider: 'ashby', board_identifier: 'rl', source_status: 'verified_active' },
      { fetchImpl: vi.fn().mockResolvedValue(makeJsonResponse('Too many requests', 429)) }
    );
    expect(rateLimitRes.ok).toBe(false);
    expect(rateLimitRes.rateLimited).toBe(true);

    const abortErr = new Error('Timed out');
    abortErr.name = 'AbortError';
    const timeoutRes = await fetchCompanySourceWithAdapter(
      { company_name: 'TimeoutCo', ats_provider: 'greenhouse', board_identifier: 'to', source_status: 'verified_active' },
      { fetchImpl: vi.fn().mockRejectedValue(abortErr) }
    );
    expect(timeoutRes.ok).toBe(false);
    expect(timeoutRes.timedOut).toBe(true);

    // Partial failure batch: 1 failing source + 1 healthy source + 1 manual_only source
    const batchFetch = vi.fn(async (url) => {
      if (url.includes('failco')) return makeJsonResponse('Server error', 500);
      return makeJsonResponse({ jobs: [{ id: 'ok-1', title: 'Analyst', location: { name: 'Bengaluru' } }] });
    });
    const batch = await runCompanyDiscoveryBatch(
      [
        { company_name: 'FailCo', ats_provider: 'greenhouse', board_identifier: 'failco', source_status: 'verified_active' },
        { company_name: 'OkCo', ats_provider: 'greenhouse', board_identifier: 'okco', source_status: 'verified_active' },
        { company_name: 'ManualCo', ats_provider: 'manual', board_identifier: null, source_status: 'manual_only' }
      ],
      { fetchImpl: batchFetch }
    );
    expect(batch.counts.verified_active).toBe(1);
    expect(batch.counts.failed).toBe(1);
    expect(batch.counts.manual_only).toBe(1);
    expect(batch.jobs).toHaveLength(1);
    expect(batch.jobs[0].company).toBe('OkCo');
  });
});

describe.skipIf(process.env.RUN_LIVE_ATS_SMOKE !== '1')('Unit 04 — Live ATS endpoint smoke verification (network)', () => {
  it('fetches and validates live postings from all 4 verified ATS provider types', async () => {
    const sampleByProvider = ['greenhouse', 'lever', 'ashby', 'smartrecruiters'].map((p) =>
      companiesSeed.find((c) => c.source_status === 'verified_active' && c.ats_provider === p)
    );
    expect(sampleByProvider.every(Boolean)).toBe(true);

    const batch = await runCompanyDiscoveryBatch(sampleByProvider, { maxPages: 1, pageLimit: 20 });
    expect(batch.counts.verified_active).toBe(4);
    expect(batch.jobs.length).toBeGreaterThan(0);
  }, 30000);
});
