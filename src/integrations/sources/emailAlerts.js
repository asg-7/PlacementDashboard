import { createJob, createJobSource } from '../../domain/canonicalModel.js';
import { classifyJobEligibility } from '../../domain/jobClassifier.js';
import { parseAndNormalizeSalary } from '../../domain/jobIntelligence.js';
import { classifyLocationPriority } from '../../domain/jobParser.js';
import { prepareJobDescriptionForStorage } from '../../utils/jdCompression.js';

const PORTAL_HOST_PROVIDER = [
  ['linkedin.com', 'linkedin'],
  ['naukri.com', 'naukri'],
  ['instahyre.com', 'instahyre'],
  ['wellfound.com', 'wellfound'],
  ['angel.co', 'wellfound'],
  ['startuparena.gg', 'startuparena'],
  ['hirist.tech', 'hirist'],
  ['hirist.com', 'hirist'],
  ['glassdoor.', 'glassdoor'],
  ['internshala.com', 'internshala'],
  ['unstop.com', 'unstop'],
  ['indeed.', 'indeed']
];

export function detectProviderFromAlertText(text = '', explicitProvider = '') {
  if (explicitProvider && explicitProvider !== 'auto') return explicitProvider;
  const lower = String(text || '').toLowerCase();
  for (const [host, provider] of PORTAL_HOST_PROVIDER) {
    if (lower.includes(host)) return provider;
  }
  if (lower.includes('naukri')) return 'naukri';
  if (lower.includes('linkedin')) return 'linkedin';
  if (lower.includes('instahyre')) return 'instahyre';
  if (lower.includes('wellfound')) return 'wellfound';
  if (lower.includes('hirist')) return 'hirist';
  return 'user_added';
}

/**
 * Parses pasted job-alert emails or multi-line portal alert digests from
 * LinkedIn, Naukri, Instahyre, Wellfound, or Hirist.tech into normalised canonical jobs.
 * Never scrapes login-gated portals or fabricates missing fields.
 */
export function parseJobAlertEmailText(
  rawText = '',
  { provider = 'auto', nowIso = new Date().toISOString(), settings = {} } = {}
) {
  const input = String(rawText || '').trim();
  if (!input) return { ok: false, error: 'Paste job alert email text or listing blocks first.', jobs: [] };

  // Split by blank lines or repeated separators into candidate blocks
  const blocks = input
    .split(/\n\s*\n+|---+/g)
    .map((b) => b.trim())
    .filter((b) => b.length >= 10);

  const jobs = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const urlMatch = block.match(/https?:\/\/[^\s<>"')]+/i);
    const listingUrl = urlMatch ? urlMatch[0] : '';
    const blockProvider = detectProviderFromAlertText(block, provider);

    // Try patterns: "Title at Company - Location" or line 0 = Title, line 1 = Company
    let title = '';
    let company = '';
    let locationRaw = '';

    const first = lines[0] || '';
    const atMatch = first.match(/^(.+?)\s+(?:at|@|-|–|\|)\s+(.+)$/i);
    if (atMatch) {
      title = atMatch[1].trim();
      const rest = atMatch[2].split(/\s*[·|,–-]\s*/);
      company = (rest[0] || '').trim();
      locationRaw = rest.slice(1).join(', ').trim();
    } else {
      title = first.replace(/^role:\s*/i, '').trim();
      company = (lines[1] || '').replace(/^company:\s*/i, '').trim();
      locationRaw = (lines.find((l) => /^(location|city):/i.test(l)) || '').replace(/^(location|city):\s*/i, '').trim();
    }

    if (!locationRaw) {
      const locHit = block.match(/\b(Bengaluru|Bangalore|Hyderabad|Pune|Mumbai|Chennai|Delhi|Gurugram|Gurgaon|Noida|Kolkata|Remote(?:\s*-\s*India)?)\b/i);
      if (locHit) locationRaw = locHit[0];
    }

    if (!title) continue;
    if (!company) company = `${blockProvider} Alert Listing`;

    const locInfo = classifyLocationPriority(locationRaw);
    const sal = parseAndNormalizeSalary(block);
    const elig = classifyJobEligibility({ title, description: block, location: locInfo.normalizedLocation }, settings);
    const storedJd = prepareJobDescriptionForStorage(block, false);

    const job = createJob({
      company,
      title,
      officialApplicationUrl: listingUrl,
      canonicalJobUrl: listingUrl,
      sourceUrl: listingUrl,
      provider: blockProvider,
      sourceType: 'manual_only',
      sourceIdentifier: `${blockProvider} Alert Import`,
      location: locInfo.normalizedLocation,
      locationPriorityRank: locInfo.priorityRank,
      workMode: /\bremote\b/i.test(block) ? 'remote' : /\bhybrid\b/i.test(block) ? 'hybrid' : 'unknown',
      employmentType: /\bintern\b/i.test(block) ? 'internship' : 'full_time',
      jobDescriptionCompressed: storedJd.compressed,
      jdTruncated: storedJd.truncated,
      salaryStatus: sal.disclosureStatus === 'disclosed' ? 'third-party-reported' : 'undisclosed',
      disclosedSalaryRange: sal.disclosureStatus === 'disclosed' ? sal.summary : '',
      eligibilityResult: elig.label,
      eligibilityDisplayLabel: elig.displayLabel,
      eligibilityExplanation: elig.explanation,
      verificationLevel: 'unverified',
      nowIso
    });
    job.sources = [
      createJobSource({
        canonical_job_id: job.canonical_job_id,
        provider: blockProvider,
        sourceClass: 'third_party',
        sourceType: 'manual_only',
        sourceUrl: listingUrl,
        sourceStatus: 'unverified',
        discoveredAt: nowIso
      })
    ];
    jobs.push(job);
  }

  return {
    ok: jobs.length > 0,
    error: jobs.length === 0 ? 'Could not extract any structured job blocks from pasted alert text.' : null,
    jobs
  };
}
