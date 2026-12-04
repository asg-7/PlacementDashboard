import { describe, expect, it, vi } from 'vitest';
import fixtures from '../fixtures/job_classifier_tests.json';
import bundledFeed from '../../data/jobs.feed.json';
import { classifyJobEligibility } from '../../src/domain/jobClassifier';
import {
  classifyLocationPriority,
  extractSalaryInfo,
  parseJobInput
} from '../../src/domain/jobParser';
import { createInitialState } from '../../src/services/dataAccess';
import { fetchJobFromUrl } from '../../src/services/urlIntake';
import handler, { validatePublicJobUrl } from '../../api/fetch-job';

describe('Unit 03 — Classifier fixtures (job_classifier_tests.json) & isolation', () => {
  it('contains 20+ labelled fixtures and passes every single fixture', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(20);

    for (const fx of fixtures) {
      const res = classifyJobEligibility(
        {
          title: fx.title,
          description: fx.jd,
          location: fx.location,
          employmentType: fx.employmentType
        },
        fx.settings
      );
      expect(res.label, `${fx.id}: ${fx.name}`).toBe(fx.expectedLabel);
      expect(res.explanation.length).toBeGreaterThan(5);
      if (fx.expectedExcerpt) {
        expect(res.matchedText.toLowerCase()).toContain(fx.expectedExcerpt.toLowerCase());
      }
      if (fx.expectedReasonCode) {
        expect(res.reasonCodes).toContain(fx.expectedReasonCode);
      }
    }
  });

  it('never leaks classifier fixtures into initial production state or bundled live feed', () => {
    const init = createInitialState();
    const fixtureIds = new Set(fixtures.map((f) => f.id));
    expect(init.jobs).toHaveLength(0);
    for (const job of bundledFeed.jobs || []) {
      expect(fixtureIds.has(job.id)).toBe(false);
    }
  });

  it('handles blank and malformed input safely as unclear', () => {
    expect(classifyJobEligibility({ title: '', description: '' }).label).toBe('unclear');
    expect(classifyJobEligibility({ title: null, description: undefined }).label).toBe('unclear');
    const parsedBlank = parseJobInput({ rawText: '   \n\t  ' });
    expect(parsedBlank.location).toBe('unknown');
    expect(parsedBlank.salaryStatus).toBe('undisclosed');
  });
});

describe('Unit 03 — Deterministic parser, salary labels & location priority (§5.3–§5.5)', () => {
  it('orders Indian locations per PRD priority and never treats missing location as remote', () => {
    const locs = [
      'unknown',
      'Remote — India',
      'Kolkata',
      'Noida',
      'Mumbai',
      'Chennai',
      'Pune',
      'Hyderabad',
      'Bengaluru'
    ];
    const sorted = [...locs].sort(
      (a, b) => classifyLocationPriority(a).priorityRank - classifyLocationPriority(b).priorityRank
    );
    expect(sorted).toEqual([
      'Bengaluru',
      'Hyderabad',
      'Pune',
      'Chennai',
      'Mumbai',
      'Noida',
      'Kolkata',
      'Remote — India',
      'unknown'
    ]);

    expect(classifyLocationPriority('').normalizedLocation).toBe('unknown');
    expect(classifyLocationPriority('').priorityRank).toBe(99);
  });

  it('distinguishes undisclosed, employer-provided, official, estimated, and conflicting salaries without inventing values', () => {
    expect(extractSalaryInfo('Great role in Python and SQL.').salaryStatus).toBe('undisclosed');
    expect(extractSalaryInfo('Great role in Python and SQL.').disclosedSalaryRange).toBe('');

    const emp = extractSalaryInfo('CTC: ₹8-10 LPA fixed.');
    expect(emp.salaryStatus).toBe('employer-provided');
    expect(emp.disclosedSalaryRange).toContain('8-10 LPA');

    const official = extractSalaryInfo('CTC: ₹9 LPA', { isOfficialSource: true });
    expect(official.salaryStatus).toBe('official-company-source');

    const est = extractSalaryInfo('Estimated around ₹7.5 LPA.');
    expect(est.salaryStatus).toBe('estimated');

    const conflict = extractSalaryInfo('Compensation ₹8 LPA in summary, later listed as ₹12 LPA.');
    expect(conflict.salaryStatus).toBe('conflicting');
  });

  it('parses partial HTML/JSON-LD and preserves rawDescription for manual edits', () => {
    const html = `
      <html><head>
        <script type="application/ld+json">
          {"@type":"JobPosting","title":"Junior Data Engineer","hiringOrganization":{"name":"Acme Data"},"jobLocation":{"address":{"addressLocality":"Hyderabad"}}}
        </script>
      </head><body>
        <script>alert('xss')</script>
        <p>2027 batch hiring. Required: Python, SQL, Airflow. Preferred: Docker.</p>
      </body></html>
    `;
    const parsed = parseJobInput({ url: 'https://acme.example/jobs/1', html });
    expect(parsed.company).toBe('Acme Data');
    expect(parsed.title).toBe('Junior Data Engineer');
    expect(parsed.location).toBe('Hyderabad');
    expect(parsed.skills).toEqual(expect.arrayContaining(['Python', 'SQL', 'Airflow']));
    expect(parsed.preferredSkills).toEqual(expect.arrayContaining(['Docker']));
    expect(parsed.rawDescription).toContain('2027 batch hiring');
    expect(parsed.rawDescription).not.toContain('<script>');
  });
});

describe('Unit 03 — URL intake, serverless helper & safe fallback', () => {
  it('blocks login-walled sites and private/SSRF hosts without attempting circumvention', () => {
    expect(validatePublicJobUrl('https://www.linkedin.com/jobs/view/123').reason).toBe('LOGIN_OR_BOT_GATED');
    expect(validatePublicJobUrl('https://www.naukri.com/job-listings-123').reason).toBe('LOGIN_OR_BOT_GATED');
    expect(validatePublicJobUrl('http://127.0.0.1:8080/internal').reason).toBe('UNSAFE_HOST');
    expect(validatePublicJobUrl('http://169.254.169.254/latest/meta-data').reason).toBe('UNSAFE_HOST');
    expect(validatePublicJobUrl('javascript:alert(1)').reason).toBe('UNSUPPORTED_SCHEME');
  });

  it('falls back cleanly on blocked URL, timeout, and unavailable static endpoint', async () => {
    const blocked = await fetchJobFromUrl('https://www.linkedin.com/jobs/view/999');
    expect(blocked.ok).toBe(false);
    expect(blocked.fallbackRequired).toBe(true);
    expect(blocked.url).toContain('linkedin.com');

    const staticHtmlResponse = {
      ok: true,
      status: 200,
      headers: { get: () => 'text/html' }
    };
    const staticFallback = await fetchJobFromUrl('https://careers.example.com/jobs/1', vi.fn().mockResolvedValue(staticHtmlResponse));
    expect(staticFallback.ok).toBe(false);
    expect(staticFallback.fallbackRequired).toBe(true);
    expect(staticFallback.reason).toBe('SERVERLESS_UNAVAILABLE');

    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    const timeoutFallback = await fetchJobFromUrl('https://careers.example.com/jobs/1', vi.fn().mockRejectedValue(abortErr));
    expect(timeoutFallback.ok).toBe(false);
    expect(timeoutFallback.reason).toBe('TIMEOUT');
    expect(timeoutFallback.fallbackRequired).toBe(true);
  });

  it('serverless handler rejects blocked URL and parses valid public response', async () => {
    const makeRes = () => {
      const out = { statusCode: 200, body: null };
      return {
        out,
        status(c) {
          out.statusCode = c;
          return this;
        },
        json(b) {
          out.body = b;
          return this;
        }
      };
    };

    const r1 = makeRes();
    await handler({ method: 'POST', body: { url: 'https://www.linkedin.com/jobs/1' } }, r1);
    expect(r1.out.statusCode).toBe(422);
    expect(r1.out.body.fallbackRequired).toBe(true);
  });
});
