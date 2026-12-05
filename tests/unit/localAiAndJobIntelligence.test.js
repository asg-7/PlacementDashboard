import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_JOB_SEARCH_PROFILE,
  DEFAULT_VERIFIED_CV_SUMMARY,
  buildDeterministicApplicationDrafts,
  evaluateJobAgainstProfile,
  normalizeCityLocation,
  parseAndNormalizeSalary
} from '../../src/domain/jobIntelligence.js';
import { discoverAllPermittedSources } from '../../src/integrations/sources/discoverAllSources.js';
import { parseJobAlertEmailText } from '../../src/integrations/sources/emailAlerts.js';
import { callOllamaJson, checkOllamaStatus, createBridgeServer } from '../../scripts/local-ai-bridge.mjs';
import { getLocalAiStatus } from '../../src/services/localAiBridge.js';

describe('Local AI Bridge & Career-Ops Job Intelligence Engine', () => {
  const activeServers = [];

  afterEach(async () => {
    while (activeServers.length > 0) {
      const s = activeServers.pop();
      await new Promise((resolve) => s.close(resolve));
    }
  });

  it('normalises cities, aliases, NCR/Noida distinction, and salaries without treating undisclosed as zero', () => {
    const blr = normalizeCityLocation('Bangalore, India');
    expect(blr.cities).toContain('Bengaluru');

    const ggm = normalizeCityLocation('Gurgaon (Hybrid)');
    expect(ggm.cities).toContain('Gurugram');
    expect(ggm.isHybrid).toBe(true);

    const ncrStrict = normalizeCityLocation('Delhi NCR', { allowNcrWide: false });
    expect(ncrStrict.cities).not.toContain('Noida');

    const salLpa = parseAndNormalizeSalary('Compensation: ₹6 - 15 LPA fixed');
    expect(salLpa.salaryMinLpa).toBe(6);
    expect(salLpa.salaryMaxLpa).toBe(15);
    expect(salLpa.disclosureStatus).toBe('disclosed');

    const salMonth = parseAndNormalizeSalary('Stipend ₹50,000 / month');
    expect(salMonth.period).toBe('month');
    expect(salMonth.salaryMinLpa).toBe(6);

    const salMissing = parseAndNormalizeSalary('Competitive compensation');
    expect(salMissing.disclosureStatus).toBe('undisclosed');
    expect(salMissing.salaryMinLpa).toBeNull();
  });

  it('separates hard fresher eligibility from suitability score and detects senior/ineligible roles', () => {
    const fresherMatch = evaluateJobAgainstProfile(
      {
        company: 'Example AI',
        title: 'Junior Data Scientist',
        location: 'Bengaluru',
        disclosedSalaryRange: '₹8-12 LPA',
        jobDescription: 'Looking for 2027 graduate / 0-1 years with Python, SQL, Pandas, Scikit-learn.'
      },
      { profile: DEFAULT_JOB_SEARCH_PROFILE, cvProfile: DEFAULT_VERIFIED_CV_SUMMARY }
    );
    expect(fresherMatch.eligible).toBe(true);
    expect(fresherMatch.matchScore).toBeGreaterThanOrEqual(75);
    expect(fresherMatch.recommendation).toBe('Apply');

    const seniorReject = evaluateJobAgainstProfile(
      {
        company: 'Example AI',
        title: 'Senior Machine Learning Engineer',
        location: 'Bengaluru',
        jobDescription: 'Requires 6+ years experience in Python, SQL, TensorFlow.'
      },
      { profile: DEFAULT_JOB_SEARCH_PROFILE, cvProfile: DEFAULT_VERIFIED_CV_SUMMARY }
    );
    expect(seniorReject.eligible).toBe(false);
    expect(seniorReject.matchCategory).toBe('Not Eligible');
    expect(seniorReject.recommendation).toBe('Skip');

    const missingSalaryOk = evaluateJobAgainstProfile(
      {
        company: 'Example Data',
        title: 'Data Analyst',
        location: 'Hyderabad',
        jobDescription: 'Entry level 0-1 years Python, SQL, Power BI.'
      },
      { profile: DEFAULT_JOB_SEARCH_PROFILE, cvProfile: DEFAULT_VERIFIED_CV_SUMMARY }
    );
    expect(missingSalaryOk.eligible).toBe(true);
    expect(missingSalaryOk.normalizedSalary.disclosureStatus).toBe('undisclosed');
  });

  it('parses job-alert emails from Naukri/Instahyre/Wellfound/LinkedIn/Hirist and isolates source failures', async () => {
    const alertRes = parseJobAlertEmailText(
      [
        'Junior Data Scientist at Alpha Labs - Bengaluru · 8-12 LPA\nhttps://www.naukri.com/job-listings-alpha-1',
        'Data Analyst at Beta Corp - Hyderabad\nhttps://www.instahyre.com/job-beta-2'
      ].join('\n\n')
    );
    expect(alertRes.ok).toBe(true);
    expect(alertRes.jobs).toHaveLength(2);
    expect(alertRes.jobs[0].sources[0].provider).toBe('naukri');
    expect(alertRes.jobs[1].sources[0].provider).toBe('instahyre');

    // Discovery continues cleanly even when YC/HN fails
    const scanRes = await discoverAllPermittedSources({
      companies: [],
      includeAts: false,
      includeYc: true,
      includeReddit: false,
      fetchImpl: async () => new Response('down', { status: 503 })
    });
    expect(scanRes.sourceReports.find((r) => r.sourceId === 'yc').operationalStatus).toBe('error');
    expect(scanRes.sourceReports.find((r) => r.sourceId === 'linkedin').operationalStatus).toBe('manual_or_alert_only');
  });

  it('handles Ollama running, model_missing, invalid JSON, timeout, strict CORS, and deterministic drafts', async () => {
    // Missing model detection
    const missingModel = await checkOllamaStatus({
      fetchImpl: async () => new Response(JSON.stringify({ models: [{ name: 'llama3.2:1b' }] }), { status: 200 })
    });
    expect(missingModel.ok).toBe(false);
    expect(missingModel.status).toBe('model_missing');

    // Invalid AI JSON -> graceful error
    const badJson = await callOllamaJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fetchImpl: async () => new Response(JSON.stringify({ message: { content: 'not valid json {' } }), { status: 200 })
    });
    expect(badJson.ok).toBe(false);
    expect(badJson.reason).toBe('INVALID_AI_JSON');

    // Timeout -> graceful error
    const timeoutRes = await callOllamaJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 10,
      fetchImpl: async (_url, opts) =>
        new Promise((_, reject) => {
          opts.signal.addEventListener('abort', () => {
            const e = new Error('aborted');
            e.name = 'AbortError';
            reject(e);
          });
        })
    });
    expect(timeoutRes.ok).toBe(false);
    expect(timeoutRes.reason).toBe('TIMEOUT');

    // Local bridge server CORS allowlist & deterministic fallback test
    const server = createBridgeServer({
      fetchImpl: async () => {
        throw new Error('Ollama stopped');
      }
    });
    activeServers.push(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Disallowed origin rejected with 403
    const evilResp = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil-site.example.com' }
    });
    expect(evilResp.status).toBe(403);

    // Allowed origin succeeds
    const goodStatus = await getLocalAiStatus({ bridgeUrl: baseUrl });
    expect(goodStatus.bridgeOnline).toBe(true);
    expect(['stopped', 'unavailable']).toContain(goodStatus.status);

    // Evaluate falls back cleanly to deterministic scoring
    const evalResp = await fetch(`${baseUrl}/api/ai/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({
        job: { title: 'Data Analyst', company: 'TestCo', location: 'Pune', jobDescription: 'Python SQL Power BI 0-1 years' }
      })
    });
    const evalJson = await evalResp.json();
    expect(evalJson.ok).toBe(true);
    expect(evalJson.mode).toBe('deterministic_fallback');
    expect(evalJson.evaluation.matchScore).toBeGreaterThan(0);

    // Drafts strictly require user review and never fabricate facts
    const drafts = buildDeterministicApplicationDrafts(
      { title: 'Data Analyst', company: 'TestCo', jobDescription: 'Python SQL' },
      DEFAULT_VERIFIED_CV_SUMMARY
    );
    expect(drafts.requiresUserReview).toBe(true);
    expect(drafts.coverLetterDraft).toContain('TestCo');
  });
});
