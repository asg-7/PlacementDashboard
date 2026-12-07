import { createJob, createJobSource } from '../../domain/canonicalModel.js';
import { classifyExperienceBand, classifyJobEligibility } from '../../domain/jobClassifier.js';
import { parseAndNormalizeSalary } from '../../domain/jobIntelligence.js';
import { classifyLocationPriority } from '../../domain/jobParser.js';
import { inferRoleFamilyWithConfidence } from '../../domain/rolePrep.js';
import { inferRoleLane } from '../../utils/eligibility.js';
import { prepareJobDescriptionForStorage } from '../../utils/jdCompression.js';

export const DEFAULT_REDDIT_COMMUNITIES = [
  {
    subreddit: 'developersIndia',
    label: 'r/developersIndia',
    category: 'india_tech',
    enabled: true,
    note: 'India tech community — mixed discussions, hiring leads & referrals'
  },
  {
    subreddit: 'FresherTechJobsIndia',
    label: 'r/FresherTechJobsIndia',
    category: 'india_fresher',
    enabled: true,
    note: 'India entry-level & fresher tech hiring leads'
  },
  {
    subreddit: 'IndiaJobs',
    label: 'r/IndiaJobs',
    category: 'india_general',
    enabled: true,
    note: 'India hiring posts & referrals'
  },
  {
    subreddit: 'InternshipsIndia',
    label: 'r/InternshipsIndia',
    category: 'india_internships',
    enabled: true,
    note: 'India internship leads & PPO opportunities'
  },
  {
    subreddit: 'bangalorejob',
    label: 'r/bangalorejob',
    category: 'india_city',
    enabled: true,
    note: 'Bengaluru local hiring & referral leads'
  },
  {
    subreddit: 'remotejobs',
    label: 'r/remotejobs',
    category: 'remote',
    enabled: false,
    note: 'Global remote job leads (check India eligibility)'
  },
  {
    subreddit: 'forhire',
    label: 'r/forhire',
    category: 'remote',
    enabled: false,
    note: 'Hiring & contract leads ([Hiring] posts)'
  },
  {
    subreddit: 'digitalnomad',
    label: 'r/digitalnomad',
    category: 'remote',
    enabled: false,
    note: 'Remote work community (mostly discussion; filter for hiring leads)'
  },
  {
    subreddit: 'cscareerquestions',
    label: 'r/cscareerquestions',
    category: 'career',
    enabled: false,
    note: 'CS career community (mostly discussion; filter for hiring leads)'
  },
  {
    subreddit: 'remotework',
    label: 'r/remotework',
    category: 'remote',
    enabled: false,
    note: 'Remote work leads & discussions'
  }
];

const UNIDENTIFIED_COMPANY = 'Company not identified — verify lead';

export function classifyRedditLead(title = '', selftext = '') {
  const titleStr = String(title || '').trim();
  const bodyStr = String(selftext || '').trim();
  const combined = `${titleStr}\n${bodyStr}`;

  // Discussion / advice / rant / resume review / seeking referral (NOT an employer vacancy)
  const seekingReferralOrAdviceRe =
    /\b(looking\s+for\s+(?:a\s+)?referral|need\s+(?:a\s+)?referral|anyone\s+(?:can\s+)?refer|resume\s+review|roast\s+my\s+resume|career\s+advice|interview\s+experience|salary\s+check|ctc\s+check|should\s+i\s+join|how\s+do\s+i|help\s+me\s+choose|is\s+it\s+worth|rant|layoff|ghosted)\b/i;
  const explicitHiringTagRe =
    /\[hiring\]|\bwe\s+are\s+hiring\b|\bwe['’]re\s+hiring\b|\bhiring\s+for\b|\bopen\s+(?:position|role)s?\b|\bjob\s+opening\b/i;
  const referralOfferRe =
    /\b(offering\s+referrals?|can\s+refer|happy\s+to\s+refer|dm\s+(?:me\s+)?for\s+(?:a\s+)?referral|referrals?\s+(?:available|open)|will\s+refer|\[referral\])\b/i;
  const hiringSignalRe =
    /\b(looking\s+to\s+hire|dm\s+me\s+(?:your\s+)?(?:resume|cv|github)|dms?\s+open|building\s+(?:my|our)\s+team|founder\s+hiring|hiring\s+(?:an?\s+)?(?:intern|fresher|developer|engineer|analyst))\b/i;

  if (referralOfferRe.test(combined) && !explicitHiringTagRe.test(titleStr)) {
    return { leadKind: 'referral', confidence: 'medium' };
  }
  if (seekingReferralOrAdviceRe.test(combined) && !explicitHiringTagRe.test(combined) && !hiringSignalRe.test(combined)) {
    return { leadKind: 'discussion', confidence: 'medium' };
  }
  if (explicitHiringTagRe.test(combined)) {
    return { leadKind: 'job_post', confidence: 'medium' };
  }
  if (hiringSignalRe.test(combined)) {
    return { leadKind: 'hiring_signal', confidence: 'low' };
  }
  if (/\?$/.test(titleStr) && !/\b(apply|salary|lpa|ctc|jd|link)\b/i.test(bodyStr)) {
    return { leadKind: 'discussion', confidence: 'low' };
  }
  return { leadKind: 'unknown', confidence: 'low' };
}

export function extractConservativeCompanyAndRole(title = '', selftext = '') {
  const titleStr = String(title || '').replace(/^\[(?:hiring|referral|job|internship)\]\s*/i, '').trim();
  const bodyStr = String(selftext || '');

  // Explicit "Company: X" or "Organization: X" line in body
  const explicitCoMatch = bodyStr.match(/(?:^|\n)\s*(?:company|organization|employer)\s*[:-]\s*([A-Z0-9][A-Za-z0-9&.,' -]{1,50})/m);
  let company = explicitCoMatch ? explicitCoMatch[1].trim() : '';

  // "[Hiring] Role at Company" or "Role @ Company"
  let role = '';
  const atMatch = titleStr.match(/^(.{3,80}?)\s+(?:at|@)\s+([A-Z][A-Za-z0-9&.' -]{1,45})(?:\s*[-–—|(|]|$)/);
  if (atMatch) {
    role = atMatch[1].trim();
    if (!company) company = atMatch[2].trim();
  }

  // "Company is hiring Role"
  if (!company) {
    const isHiringMatch = titleStr.match(/^([A-Z][A-Za-z0-9&.' -]{1,40})\s+is\s+hiring(?:\s+for)?\s+(.{3,80})$/i);
    if (isHiringMatch) {
      company = isHiringMatch[1].trim();
      role = isHiringMatch[2].trim();
    }
  }

  const cleanCompany = company && !/^(remote|india|bengaluru|bangalore|hiring|startup|tech|my\s+company|our\s+team|a\s+startup)$/i.test(company)
    ? company
    : '';

  return {
    company: cleanCompany || UNIDENTIFIED_COMPANY,
    employerIdentityStatus: cleanCompany ? 'confirmed' : 'unconfirmed',
    title: (role || titleStr || 'Reddit Hiring Lead').slice(0, 110)
  };
}

function extractOutboundApplyUrl(postData = {}, permalinkUrl = '') {
  const direct = String(postData.url || '').trim();
  if (
    direct &&
    /^https?:\/\//i.test(direct) &&
    !direct.includes('reddit.com/') &&
    !direct.includes('redd.it/')
  ) {
    return direct;
  }
  const body = String(postData.selftext || '');
  const urls = [...body.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)].map((m) => m[0]);
  const external = urls.find((u) => !u.includes('reddit.com/') && !u.includes('redd.it/') && u !== permalinkUrl);
  return external || '';
}

/**
 * Public read-only Reddit JSON check (zero login cookies, zero scraping bypass).
 * Respects HTTP 403/429 blocks honestly and marks source status accordingly.
 */
export async function fetchRedditJobs({
  subreddit = 'developersIndia',
  fetchImpl = globalThis.fetch,
  redditAccessToken = null,
  userAgent = 'PlacementOS2027-LocalJobCheck/1.0',
  nowIso = new Date().toISOString(),
  settings = {},
  timeoutMs = 7000
} = {}) {
  if (typeof fetchImpl !== 'function') {
    return {
      source: 'reddit',
      subreddit: `r/${subreddit}`,
      sourceName: `Reddit (r/${subreddit})`,
      operationalStatus: 'error',
      success: false,
      fetchedAt: nowIso,
      retrievedCount: 0,
      jobLeadsCount: 0,
      referralLeadsCount: 0,
      needsReviewCount: 0,
      discussionsFilteredCount: 0,
      jobs: [],
      error: 'Fetch API unavailable'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const useOauth = Boolean(redditAccessToken);
    const endpoint = useOauth
      ? `https://oauth.reddit.com/r/${encodeURIComponent(subreddit)}/search?q=hiring+OR+fresher+OR+referral&restrict_sr=1&sort=new&limit=15&raw_json=1`
      : `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/search.json?q=hiring+OR+fresher+OR+referral&restrict_sr=1&sort=new&limit=15`;
    const headers = { 'User-Agent': userAgent };
    if (useOauth) headers.Authorization = `Bearer ${redditAccessToken}`;
    const resp = await fetchImpl(endpoint, {
      signal: controller.signal,
      headers
    });
    if (!resp.ok) {
      return {
        source: 'reddit',
        subreddit: `r/${subreddit}`,
        sourceName: `Reddit (r/${subreddit})`,
        operationalStatus: resp.status === 403 || resp.status === 429 ? 'rate_limited_or_blocked' : 'error',
        httpStatus: resp.status,
        success: false,
        fetchedAt: nowIso,
        retrievedCount: 0,
        jobLeadsCount: 0,
        referralLeadsCount: 0,
        needsReviewCount: 0,
        discussionsFilteredCount: 0,
        jobs: [],
        error: `Reddit returned HTTP ${resp.status} — use Social Hiring search shortcuts or manual Reddit URL capture.`
      };
    }

    const json = await resp.json();
    const children = Array.isArray(json?.data?.children) ? json.data.children : [];
    const jobs = [];
    let retrievedCount = 0;
    let jobLeadsCount = 0;
    let referralLeadsCount = 0;
    let needsReviewCount = 0;
    let discussionsFilteredCount = 0;

    for (const item of children) {
      const d = item?.data;
      if (!d || !d.title) continue;
      const text = `${d.title}\n${d.selftext || ''}`;
      if (!/\b(hiring|opening|referral|fresher|intern|job|developer|analyst|engineer|data)\b/i.test(text)) continue;

      retrievedCount += 1;
      const { leadKind, confidence } = classifyRedditLead(d.title, d.selftext || '');
      if (leadKind === 'discussion') {
        discussionsFilteredCount += 1;
        continue;
      }

      const postUrl = d.permalink ? `https://www.reddit.com${d.permalink}` : d.url || '';
      const outboundApplyUrl = extractOutboundApplyUrl(d, postUrl);
      const { company, employerIdentityStatus, title } = extractConservativeCompanyAndRole(d.title, d.selftext || '');
      const sal = parseAndNormalizeSalary(text);
      const locInfo = classifyLocationPriority(text);
      const elig = classifyJobEligibility({ title: d.title, description: d.selftext || '' }, settings);
      const expInfo = classifyExperienceBand({ title: d.title, description: d.selftext || '' });
      const roleInfo = inferRoleFamilyWithConfidence({ title: d.title, jobDescription: d.selftext || '' });
      const roleLane = inferRoleLane(d.title, d.selftext || '');
      const seniority =
        elig.label === 'senior' || expInfo.band === '3_plus'
          ? 'senior'
          : /\bintern\b/i.test(text)
            ? 'internship'
            : ['eligible', 'likely_eligible'].includes(elig.label) || ['fresher', '0_1', '0_2'].includes(expInfo.band)
              ? 'entry_level'
              : expInfo.band === '1_2'
                ? 'junior_mid'
                : 'unknown';
      const storedJd = prepareJobDescriptionForStorage(d.selftext || d.title, false);
      const sourceAuthor = d.author ? `u/${d.author}` : '';
      const sourcePostedAt = d.created_utc ? new Date(d.created_utc * 1000).toISOString() : null;
      const leadReviewStatus =
        confidence === 'low' || leadKind === 'unknown' || employerIdentityStatus === 'unconfirmed'
          ? 'needs_review'
          : 'unverified_lead';

      if (leadKind === 'referral') referralLeadsCount += 1;
      else if (leadReviewStatus === 'needs_review') needsReviewCount += 1;
      else jobLeadsCount += 1;

      const job = createJob({
        id: `reddit-${d.id}`,
        company,
        title,
        officialApplicationUrl: outboundApplyUrl,
        canonicalJobUrl: postUrl,
        sourceUrl: postUrl,
        provider: 'reddit',
        subreddit: `r/${subreddit}`,
        sourceType: 'manual_only',
        sourceIdentifier: `reddit:${d.id}`,
        externalJobId: String(d.id),
        sourcePostId: String(d.id),
        sourceAuthor,
        sourceAccount: `r/${subreddit}`,
        sourcePostedAt,
        leadKind,
        employerIdentityStatus,
        leadReviewStatus,
        experienceBand: expInfo.band,
        experienceEvidence: expInfo.evidence,
        location: locInfo.normalizedLocation,
        locationPriorityRank: locInfo.priorityRank,
        workMode: /\bremote\b/i.test(text) ? 'remote' : /\bhybrid\b/i.test(text) ? 'hybrid' : 'unknown',
        jobDescriptionCompressed: storedJd.compressed,
        jdTruncated: storedJd.truncated,
        salaryStatus: sal.disclosureStatus === 'disclosed' ? 'third-party-reported' : 'undisclosed',
        disclosedSalaryRange: sal.disclosureStatus === 'disclosed' ? sal.summary : '',
        postingDate: sourcePostedAt ? sourcePostedAt.slice(0, 10) : '',
        postingDateReliability: sourcePostedAt ? 'publish_date' : 'missing',
        roleFamily: roleInfo.family,
        roleFitResult: roleLane,
        seniority,
        eligibilityResult: elig.label,
        eligibilityDisplayLabel: elig.displayLabel,
        eligibilityExplanation: elig.explanation,
        verificationLevel: 'unverified',
        activeStatus: 'Unverified',
        nowIso
      });
      job.sources = [
        createJobSource({
          canonical_job_id: job.canonical_job_id,
          provider: 'reddit',
          subreddit: `r/${subreddit}`,
          sourceClass: 'third_party',
          sourceType: 'manual_only',
          externalJobId: String(d.id),
          sourcePostId: String(d.id),
          sourceAuthor,
          sourceAccount: `r/${subreddit}`,
          sourceUrl: postUrl,
          sourcePostedAt,
          sourceStatus: 'unverified',
          discoveredAt: nowIso
        })
      ];
      jobs.push(job);
    }

    return {
      source: 'reddit',
      subreddit: `r/${subreddit}`,
      sourceName: `Reddit (r/${subreddit})`,
      operationalStatus: 'healthy',
      success: true,
      fetchedAt: nowIso,
      retrievedCount,
      jobLeadsCount,
      referralLeadsCount,
      needsReviewCount,
      discussionsFilteredCount,
      jobs,
      error: null
    };
  } catch (err) {
    const isBrowserContext = typeof window !== 'undefined';
    const rawMsg = String(err?.message || '');
    const corsLikely = isBrowserContext && /failed to fetch|networkerror|load failed/i.test(rawMsg);
    return {
      source: 'reddit',
      subreddit: `r/${subreddit}`,
      sourceName: `Reddit (r/${subreddit})`,
      operationalStatus: corsLikely ? 'rate_limited_or_blocked' : 'error',
      success: false,
      fetchedAt: nowIso,
      retrievedCount: 0,
      jobLeadsCount: 0,
      referralLeadsCount: 0,
      needsReviewCount: 0,
      discussionsFilteredCount: 0,
      jobs: [],
      error: corsLikely
        ? 'Blocked by browser CORS policy from direct client fetch — use deployed /api/scan-jobs, local bridge, or manual subreddit search.'
        : rawMsg || 'Reddit public JSON check failed — manual capture remains available.'
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Multi-community bounded-concurrency wrapper around fetchRedditJobs.
 * Preserves per-subreddit reports and isolates failures so blocked communities
 * never drop results from healthy ones.
 */
export async function fetchRedditCommunities({
  subreddits = DEFAULT_REDDIT_COMMUNITIES.filter((c) => c.enabled),
  concurrency = 3,
  fetchImpl = globalThis.fetch,
  redditAccessToken = null,
  userAgent = 'PlacementOS2027-LocalJobCheck/1.0',
  nowIso = new Date().toISOString(),
  settings = {},
  timeoutMs = 7000
} = {}) {
  const normalizedList = (Array.isArray(subreddits) ? subreddits : [])
    .map((entry) =>
      typeof entry === 'string'
        ? { subreddit: entry.replace(/^r\//i, '').trim(), enabled: true }
        : {
            subreddit: String(entry?.subreddit || '').replace(/^r\//i, '').trim(),
            enabled: entry?.enabled !== false
          }
    )
    .filter((entry) => entry.subreddit && entry.enabled);

  const maxWorkers = Math.min(3, Math.max(1, Number(concurrency) || 3));
  const results = new Array(normalizedList.length);
  let cursor = 0;

  async function worker() {
    while (cursor < normalizedList.length) {
      const idx = cursor;
      cursor += 1;
      const item = normalizedList[idx];
      results[idx] = await fetchRedditJobs({
        subreddit: item.subreddit,
        fetchImpl,
        redditAccessToken,
        userAgent,
        nowIso,
        settings,
        timeoutMs
      });
    }
  }

  const workers = Array.from({ length: Math.min(maxWorkers, normalizedList.length) }, () => worker());
  await Promise.all(workers);

  const jobs = [];
  const sourceReports = [];
  const summary = {
    communitiesChecked: normalizedList.length,
    healthyCount: 0,
    blockedCount: 0,
    errorCount: 0,
    retrievedPosts: 0,
    jobLeads: 0,
    referralLeads: 0,
    needsReview: 0,
    discussionsFiltered: 0
  };

  for (const res of results) {
    if (!res) continue;
    jobs.push(...(res.jobs || []));
    summary.retrievedPosts += res.retrievedCount || 0;
    summary.jobLeads += res.jobLeadsCount || 0;
    summary.referralLeads += res.referralLeadsCount || 0;
    summary.needsReview += res.needsReviewCount || 0;
    summary.discussionsFiltered += res.discussionsFilteredCount || 0;

    if (res.success) summary.healthyCount += 1;
    else if (res.operationalStatus === 'rate_limited_or_blocked') summary.blockedCount += 1;
    else summary.errorCount += 1;

    sourceReports.push({
      sourceId: `reddit:${res.subreddit?.replace(/^r\//i, '') || 'unknown'}`,
      sourceName: res.sourceName,
      subreddit: res.subreddit,
      operationalStatus: res.operationalStatus,
      httpStatus: res.httpStatus ?? null,
      lastCheckedAt: nowIso,
      lastSuccessfulScan: res.success ? nowIso : null,
      retrievedCount: res.retrievedCount || 0,
      filteredCount: (res.jobs || []).length,
      jobLeadsCount: res.jobLeadsCount || 0,
      referralLeadsCount: res.referralLeadsCount || 0,
      needsReviewCount: res.needsReviewCount || 0,
      discussionsFilteredCount: res.discussionsFilteredCount || 0,
      failedCount: res.success ? 0 : 1,
      error: res.error || null
    });
  }

  return {
    fetchedAt: nowIso,
    jobs,
    sourceReports,
    summary
  };
}
