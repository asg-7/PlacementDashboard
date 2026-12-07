import { createJob, createJobSource } from '../../domain/canonicalModel.js';
import { classifyExperienceBand, classifyJobEligibility } from '../../domain/jobClassifier.js';
import { classifyLocationPriority } from '../../domain/jobParser.js';
import { parseAndNormalizeSalary } from '../../domain/jobIntelligence.js';
import { inferRoleFamilyWithConfidence } from '../../domain/rolePrep.js';
import { inferRoleLane } from '../../utils/eligibility.js';
import { prepareJobDescriptionForStorage } from '../../utils/jdCompression.js';
import { stripHtml } from '../../utils/feeds.js';

export async function fetchYcJobs({
  fetchImpl = globalThis.fetch,
  nowIso = new Date().toISOString(),
  settings = {},
  timeoutMs = 8000
} = {}) {
  if (typeof fetchImpl !== 'function') {
    return {
      source: 'yc',
      sourceName: 'Y Combinator / Startup Hiring',
      operationalStatus: 'error',
      success: false,
      fetchedAt: nowIso,
      retrievedCount: 0,
      jobs: [],
      error: 'Fetch API unavailable'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Public Hacker News Algolia API ordered by date for the latest "Ask HN: Who is hiring" thread
    const searchResp = await fetchImpl(
      'https://hn.algolia.com/api/v1/search_by_date?query=%22Who%20is%20hiring%22&tags=story&hitsPerPage=1',
      { signal: controller.signal }
    );
    if (!searchResp.ok) {
      return {
        source: 'yc',
        sourceName: 'Y Combinator / HN Who is Hiring',
        operationalStatus: 'error',
        success: false,
        fetchedAt: nowIso,
        retrievedCount: 0,
        jobs: [],
        error: `YC/HN search returned HTTP ${searchResp.status}`
      };
    }
    const searchJson = await searchResp.json();
    const storyId = searchJson?.hits?.[0]?.objectID;
    if (!storyId) {
      return {
        source: 'yc',
        sourceName: 'Y Combinator / HN Who is Hiring',
        operationalStatus: 'healthy',
        success: true,
        fetchedAt: nowIso,
        retrievedCount: 0,
        jobs: [],
        error: null
      };
    }

    const itemResp = await fetchImpl(`https://hn.algolia.com/api/v1/items/${storyId}`, {
      signal: controller.signal
    });
    if (!itemResp.ok) {
      return {
        source: 'yc',
        sourceName: 'Y Combinator / HN Who is Hiring',
        operationalStatus: 'error',
        success: false,
        fetchedAt: nowIso,
        retrievedCount: 0,
        jobs: [],
        error: `YC/HN thread returned HTTP ${itemResp.status}`
      };
    }
    const thread = await itemResp.json();
    const comments = Array.isArray(thread?.children) ? thread.children.slice(0, 60) : [];
    const jobs = [];

    for (const c of comments) {
      const plain = stripHtml(c.text || '');
      if (!plain || plain.length < 40) continue;
      // Only keep listings mentioning India, Remote, or entry-level/data/ML/SDE signals
      if (!/\b(india|bengaluru|bangalore|hyderabad|pune|mumbai|remote)\b/i.test(plain)) continue;
      const firstLine = plain.split(/\r?\n|\s*\|\s*/)[0] || '';
      const segments = plain.split('|').map((s) => s.trim());
      const company = (segments[0] || firstLine.slice(0, 45) || 'YC Startup').slice(0, 60);
      const title = (segments[1] || 'Software / Data / ML Engineer').slice(0, 90);
      const location = (segments.find((s) => /\b(india|bengaluru|bangalore|remote|hyderabad|pune|mumbai)\b/i.test(s)) || 'Remote / India').slice(0, 60);
      const urlMatch = plain.match(/https?:\/\/[^\s)>"']+/i);
      const listingUrl = `https://news.ycombinator.com/item?id=${c.id}`;
      const applyUrl = urlMatch ? urlMatch[0] : listingUrl;
      const locInfo = classifyLocationPriority(location);
      const employmentType = /\bintern\b/i.test(plain) ? 'internship' : 'full_time';
      const elig = classifyJobEligibility({ title, description: plain, location: locInfo.normalizedLocation, employmentType }, settings);
      const expInfo = classifyExperienceBand({ title, description: plain });
      const roleInfo = inferRoleFamilyWithConfidence({ title, jobDescription: plain });
      const roleLane = inferRoleLane(title, plain);
      const seniority =
        elig.label === 'senior' || expInfo.band === '3_plus'
          ? 'senior'
          : employmentType === 'internship'
            ? 'internship'
            : ['eligible', 'likely_eligible'].includes(elig.label) || ['fresher', '0_1', '0_2'].includes(expInfo.band)
              ? 'entry_level'
              : expInfo.band === '1_2'
                ? 'junior_mid'
                : 'unknown';
      const sal = parseAndNormalizeSalary(plain);
      const storedJd = prepareJobDescriptionForStorage(plain, false);

      const job = createJob({
        id: `yc-hn-${c.id}`,
        company,
        title,
        officialApplicationUrl: applyUrl,
        canonicalJobUrl: listingUrl,
        sourceUrl: listingUrl,
        provider: 'yc',
        sourceType: 'api_fed',
        sourceIdentifier: `yc:${c.id}`,
        externalJobId: String(c.id),
        location: locInfo.normalizedLocation,
        locationPriorityRank: locInfo.priorityRank,
        workMode: /\bremote\b/i.test(plain) ? 'remote' : 'unknown',
        employmentType,
        jobDescriptionCompressed: storedJd.compressed,
        jdTruncated: storedJd.truncated,
        requiredExperience: expInfo.evidence || '',
        experienceBand: expInfo.band,
        experienceEvidence: expInfo.evidence || '',
        roleFitResult: roleLane,
        roleFamily: roleInfo.family,
        seniority,
        salaryStatus: sal.disclosureStatus === 'disclosed' ? 'employer-provided' : 'undisclosed',
        disclosedSalaryRange: sal.disclosureStatus === 'disclosed' ? sal.summary : '',
        postingDate: c.created_at ? c.created_at.slice(0, 10) : '',
        eligibilityResult: elig.label,
        eligibilityDisplayLabel: elig.displayLabel,
        eligibilityExplanation: elig.explanation,
        verificationLevel: 'unverified',
        nowIso
      });
      job.sources = [
        createJobSource({
          canonical_job_id: job.canonical_job_id,
          provider: 'yc',
          sourceClass: 'third_party',
          sourceType: 'api_fed',
          externalJobId: String(c.id),
          sourceUrl: listingUrl,
          sourceStatus: 'unverified',
          discoveredAt: nowIso
        })
      ];
      jobs.push(job);
    }

    return {
      source: 'yc',
      sourceName: 'Y Combinator / HN Who is Hiring',
      operationalStatus: 'healthy',
      success: true,
      fetchedAt: nowIso,
      retrievedCount: jobs.length,
      jobs,
      error: null
    };
  } catch (err) {
    return {
      source: 'yc',
      sourceName: 'Y Combinator / HN Who is Hiring',
      operationalStatus: 'error',
      success: false,
      fetchedAt: nowIso,
      retrievedCount: 0,
      jobs: [],
      error: err?.name === 'AbortError' ? 'Timeout fetching YC/HN feed' : err?.message || 'YC fetch failed'
    };
  } finally {
    clearTimeout(timer);
  }
}
