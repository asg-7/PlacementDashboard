import { describe, expect, it } from 'vitest';
import {
  deduplicateJobs,
  parseGreenhouseJobs,
  parseLeverJobs,
  parseSmartRecruitersJobs,
  parseWorkdayJobs,
  updateSourceHealthRecord
} from '../../src/utils/feeds';

describe('Gate 2 ATS feed parsers, deduplication & source health (§9–§10)', () => {
  it('parses Greenhouse, Lever, SmartRecruiters, and Workday records cleanly', () => {
    const gh = parseGreenhouseJobs('Razorpay', {
      jobs: [{ id: 1, title: 'Data Analyst', location: { name: 'Bengaluru' }, absolute_url: 'https://boards.greenhouse.io/rzp/1', content: '<p>2027 batch</p>' }]
    });
    expect(gh).toHaveLength(1);
    expect(gh[0].sourceType).toBe('api_fed');
    expect(gh[0].verificationLevel).toBe('auto_verified');
    expect(gh[0].eligibilityResult).toBe('likely_eligible');

    const lv = parseLeverJobs('Meesho', [
      { id: 'abc', text: 'Software Intern', categories: { location: 'Bengaluru' }, hostedUrl: 'https://jobs.lever.co/meesho/abc', descriptionPlain: 'Final-year students' }
    ]);
    expect(lv[0].employmentType).toBe('internship');

    const sr = parseSmartRecruitersJobs('Freshworks', {
      content: [{ id: 's1', name: 'Backend Engineer', location: { city: 'Chennai', country: 'IN', remote: false } }]
    });
    expect(sr[0].sourceType).toBe('api_fed');

    const wd = parseWorkdayJobs('Example', {
      jobPostings: [{ title: 'Data Engineer', locationsText: 'Pune', externalPath: '/job/Pune/123' }]
    }, 'example.wd1.myworkdayjobs.com');
    expect(wd[0].sourceType).toBe('workday_fed');
    expect(wd[0].officialApplicationUrl).toBe('https://example.wd1.myworkdayjobs.com/job/Pune/123');
  });

  it('deduplicates by URL and normalized company+title+location while preserving manual state', () => {
    const merged = deduplicateJobs([
      {
        id: 'manual-1',
        company: 'Razorpay',
        title: 'Data Analyst',
        location: 'Bengaluru',
        officialApplicationUrl: 'https://boards.greenhouse.io/rzp/1/',
        verificationLevel: 'manually_confirmed',
        applicationStatus: 'Applied'
      },
      {
        id: 'gh-1',
        company: 'Razorpay',
        title: 'Data Analyst',
        location: 'Bengaluru',
        officialApplicationUrl: 'https://boards.greenhouse.io/rzp/1',
        verificationLevel: 'auto_verified',
        applicationStatus: 'Discovered'
      }
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].verificationLevel).toBe('manually_confirmed');
    expect(merged[0].applicationStatus).toBe('Applied');
  });

  it('flags source as low_yield after 3 consecutive fetches with < 5 filtered jobs and retains error state', () => {
    let h = updateSourceHealthRecord(null, { sourceName: 'Groww', atsType: 'greenhouse', ok: true, jobsReturned: 9, jobsAfterFilters: 2 });
    expect(h.status).toBe('healthy');
    h = updateSourceHealthRecord(h, { sourceName: 'Groww', atsType: 'greenhouse', ok: true, jobsReturned: 9, jobsAfterFilters: 3 });
    h = updateSourceHealthRecord(h, { sourceName: 'Groww', atsType: 'greenhouse', ok: true, jobsReturned: 9, jobsAfterFilters: 1 });
    expect(h.status).toBe('low_yield');
    expect(h.consecutiveLowYield).toBe(3);

    const errState = updateSourceHealthRecord(h, { sourceName: 'Groww', atsType: 'greenhouse', ok: false, error: 'HTTP 503', runnerBlocked: false });
    expect(errState.status).toBe('error');
    expect(errState.errorCount).toBe(1);
    expect(errState.lastSuccessfulFetch).toBeTruthy();
  });
});
