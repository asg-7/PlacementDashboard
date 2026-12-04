import { inferRoleLane } from '../utils/eligibility.js';
import { inferEmploymentType, stripHtml } from '../utils/feeds.js';

export const SALARY_CONFIDENCE_LABELS = [
  'employer-provided',
  'official-company-source',
  'third-party-reported',
  'estimated',
  'undisclosed',
  'conflicting'
];

export const LOCATION_PRIORITY_TABLE = [
  { key: 'bengaluru', label: 'Bengaluru', rank: 1, pattern: /\b(?:bengaluru|bangalore|blr)\b/i },
  { key: 'hyderabad', label: 'Hyderabad', rank: 2, pattern: /\b(?:hyderabad|hyd)\b/i },
  { key: 'pune', label: 'Pune', rank: 3, pattern: /\bpune\b/i },
  { key: 'chennai', label: 'Chennai', rank: 4, pattern: /\bchennai\b/i },
  { key: 'mumbai', label: 'Mumbai', rank: 5, pattern: /\b(?:mumbai|navi\s+mumbai|thane)\b/i },
  { key: 'ncr', label: 'NCR', rank: 6, pattern: /\b(?:ncr|delhi|new\s+delhi|gurgaon|gurugram|noida|faridabad)\b/i },
  {
    key: 'other_india',
    label: 'Other India',
    rank: 7,
    pattern: /\b(?:india|kolkata|bhubaneswar|ahmedabad|jaipur|kochi|coimbatore|indore|chandigarh|trivandrum|thiruvananthapuram|nagpur|surat|mysuru|mysore)\b/i
  },
  {
    key: 'remote_india',
    label: 'Remote — India',
    rank: 8,
    pattern: /\bremote\b.*\bindia\b|\bindia\b.*\bremote\b|\bwork\s+from\s+home\s*\(?india\)?\b/i
  }
];

const SKILL_DICTIONARY = [
  'Python', 'SQL', 'C', 'C++', 'Java', 'JavaScript', 'TypeScript', 'React', 'Node.js',
  'FastAPI', 'Django', 'Flask', 'Spring Boot', 'PostgreSQL', 'MySQL', 'MongoDB',
  'Pandas', 'NumPy', 'Scikit-learn', 'PyTorch', 'TensorFlow', 'Machine Learning',
  'Data Engineering', 'ETL', 'Airflow', 'Spark', 'Kafka', 'Snowflake', 'BigQuery',
  'Power BI', 'Tableau', 'Excel', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure',
  'Linux', 'Git', 'CI/CD', 'REST API', 'GraphQL', 'Pytest', 'Selenium'
];

export function classifyLocationPriority(rawLocation = '') {
  const loc = String(rawLocation || '').trim();
  if (!loc || /^unknown$/i.test(loc) || /^not\s+specified$/i.test(loc)) {
    return { normalizedLocation: 'unknown', tierLabel: 'Unknown', priorityRank: 99, isIndia: false };
  }

  // 1. Check top-6 metro cities first
  for (const tier of LOCATION_PRIORITY_TABLE) {
    if (tier.key === 'other_india' || tier.key === 'remote_india') continue;
    if (tier.pattern.test(loc)) {
      return {
        normalizedLocation: loc,
        tierLabel: tier.label,
        priorityRank: tier.rank,
        isIndia: true
      };
    }
  }

  // 2. Check Remote — India before generic "India" fallback in other_india
  if (LOCATION_PRIORITY_TABLE[7].pattern.test(loc) || /^remote$/i.test(loc)) {
    const isIndiaRemote = /\bindia\b/i.test(loc);
    return {
      normalizedLocation: isIndiaRemote ? 'Remote — India' : loc,
      tierLabel: isIndiaRemote ? 'Remote — India' : 'Remote (region unconfirmed)',
      priorityRank: isIndiaRemote ? 8 : 50,
      isIndia: isIndiaRemote
    };
  }

  // 3. Check other Indian cities / generic India
  const otherIndia = LOCATION_PRIORITY_TABLE[6];
  if (otherIndia.pattern.test(loc)) {
    return {
      normalizedLocation: loc,
      tierLabel: otherIndia.label,
      priorityRank: otherIndia.rank,
      isIndia: true
    };
  }

  return { normalizedLocation: loc, tierLabel: 'Other / Outside India', priorityRank: 90, isIndia: false };
}

export function extractSalaryInfo(text = '', options = {}) {
  const sourceText = String(text || '');
  const lpaMatches = [...sourceText.matchAll(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?(?:\s*[–—-]\s*\d+(?:\.\d+)?)?)\s*lpa\b/gi)];
  const stipendMatches = [...sourceText.matchAll(/(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\s*[–—-]\s*\d[\d,]*)?)\s*(?:\/|\s*per\s*)?(?:month|mo|pm)\b/gi)];

  const rawMentions = [
    ...lpaMatches.map((m) => m[0].trim()),
    ...stipendMatches.map((m) => m[0].trim())
  ];
  const uniqueMentions = [...new Set(rawMentions)];

  if (uniqueMentions.length === 0) {
    return {
      salaryStatus: 'undisclosed',
      disclosedSalaryRange: '',
      evidence: '',
      components: { fixed: null, variable: null, joiningBonus: null, equity: null, totalCtc: null, currency: 'INR', confidence: 'undisclosed' }
    };
  }

  if (uniqueMentions.length > 1) {
    return {
      salaryStatus: 'conflicting',
      disclosedSalaryRange: uniqueMentions.join(' vs '),
      evidence: uniqueMentions.join(' | '),
      components: {
        fixed: null,
        variable: null,
        joiningBonus: null,
        equity: null,
        totalCtc: uniqueMentions.join(' vs '),
        currency: 'INR',
        confidence: 'conflicting'
      }
    };
  }

  const isEstimated = /\b(?:estimated|approx|expected\s+around|up\s+to\s+est)\b/i.test(sourceText);
  const confidence = options.isOfficialSource
    ? 'official-company-source'
    : isEstimated
      ? 'estimated'
      : 'employer-provided';

  return {
    salaryStatus: confidence,
    disclosedSalaryRange: uniqueMentions[0],
    evidence: uniqueMentions[0],
    components: {
      fixed: null,
      variable: null,
      joiningBonus: null,
      equity: null,
      totalCtc: uniqueMentions[0],
      currency: 'INR',
      confidence
    }
  };
}

export function extractSkillsFromText(text = '') {
  const lower = String(text || '');
  const requiredSkills = [];
  const preferredSkills = [];

  const prefSplit = lower.split(/\b(?:preferred|nice\s+to\s+have|good\s+to\s+have|bonus\s+skills)\b[:\s]*/i);
  const mainSection = prefSplit[0] || '';
  const prefSection = prefSplit.slice(1).join(' ');

  for (const skill of SKILL_DICTIONARY) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = skill === 'C' ? /\bC\b(?![+#])/ : new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(mainSection)) {
      requiredSkills.push(skill);
    } else if (prefSection && re.test(prefSection)) {
      preferredSkills.push(skill);
    }
  }

  return { requiredSkills, preferredSkills };
}

function extractLineField(text, patterns) {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      return m[1].trim().replace(/[|•\-–—]+$/, '').trim();
    }
  }
  return '';
}

function extractLocationFromText(text = '') {
  const explicit = extractLineField(text, [
    /(?:^|\n)\s*(?:location|city|work\s+location|office)\s*[:-]\s*([^\n]{2,80})/im
  ]);
  if (explicit) return explicit;

  const found = [];
  for (const tier of LOCATION_PRIORITY_TABLE) {
    if (tier.key === 'other_india' || tier.key === 'remote_india') continue;
    if (tier.pattern.test(text)) found.push(tier.label);
  }
  if (found.length > 0) return found.join(', ');
  if (LOCATION_PRIORITY_TABLE[7].pattern.test(text)) return 'Remote — India';
  return 'unknown';
}

function extractWorkMode(text = '', location = '') {
  const combined = `${text} ${location}`;
  if (/\bhybrid\b/i.test(combined)) return 'hybrid';
  if (/\b(?:remote|work\s+from\s+home|wfh)\b/i.test(combined) && location !== 'unknown') return 'remote';
  if (/\b(?:on[-\s]?site|in[-\s]?office|work\s+from\s+office)\b/i.test(combined)) return 'on-site';
  return 'unknown';
}

function extractExperiencePhrase(text = '') {
  const m = text.match(
    /(?:experience\s*[:-]\s*([^\n]{2,50})|\b\d+\s*[–—-]\s*\d+\s*years?(?:\s+of\s+experience)?|\b\d+\+\s*years?(?:\s+of\s+experience)?|\bfreshers?\b)/i
  );
  return m ? (m[1] || m[0]).trim() : '';
}

function extractGraduationPhrase(text = '') {
  const m = text.match(/(?:202\d\s*(?:batch|graduates?|passouts?)|batch\s+of\s+202\d|final[-\s]+year\s+students|graduated\s*202\d\s*[–—-]\s*202\d)/i);
  return m ? m[0].trim() : '';
}

function extractJsonLdJobPosting(html = '') {
  const matches = [...String(html).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1]);
      const candidates = Array.isArray(parsed) ? parsed : parsed['@graph'] ? parsed['@graph'] : [parsed];
      const jp = candidates.find((c) => c && (c['@type'] === 'JobPosting' || (Array.isArray(c['@type']) && c['@type'].includes('JobPosting'))));
      if (jp) return jp;
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

/**
 * Deterministic extractor for pasted job text or fetched HTML.
 * Never invents missing salary/location; preserves rawDescription intact.
 */
export function parseJobInput({ url = '', rawText = '', html = '', company = '', title = '', isOfficialSource = false } = {}) {
  const cleanHtmlText = html ? stripHtml(html) : '';
  const rawDescription = String(rawText || cleanHtmlText || '').trim();
  const jsonLd = html ? extractJsonLdJobPosting(html) : null;

  let extractedTitle = String(title || '').trim();
  if (!extractedTitle && jsonLd?.title) extractedTitle = String(jsonLd.title).trim();
  if (!extractedTitle) {
    extractedTitle = extractLineField(rawDescription, [
      /(?:^|\n)\s*(?:role|job\s+title|position|title)\s*[:-]\s*([^\n]{2,100})/im
    ]);
  }
  if (!extractedTitle && html) {
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (h1) extractedTitle = stripHtml(h1[1]).split(/\s*[|\-–]\s*/)[0].trim();
  }
  if (!extractedTitle && rawDescription) {
    const firstLine = rawDescription.split('\n').map((l) => l.trim()).find(Boolean) || '';
    if (firstLine.length > 2 && firstLine.length <= 80 && !/[.!?]$/.test(firstLine)) {
      extractedTitle = firstLine;
    }
  }

  let extractedCompany = String(company || '').trim();
  if (!extractedCompany && jsonLd?.hiringOrganization?.name) {
    extractedCompany = String(jsonLd.hiringOrganization.name).trim();
  }
  if (!extractedCompany) {
    extractedCompany = extractLineField(rawDescription, [
      /(?:^|\n)\s*(?:company|organization|employer)\s*[:-]\s*([^\n]{2,80})/im,
      /\bat\s+([A-Z][A-Za-z0-9&.\- ]{1,40})(?:\s+for|\s+in|\.|,|\n)/
    ]);
  }

  let extractedLocation = '';
  if (jsonLd?.jobLocation?.address?.addressLocality) {
    extractedLocation = String(jsonLd.jobLocation.address.addressLocality).trim();
  }
  if (!extractedLocation) {
    extractedLocation = extractLocationFromText(rawDescription);
  }
  const locationInfo = classifyLocationPriority(extractedLocation);

  const workMode = extractWorkMode(rawDescription, locationInfo.normalizedLocation);
  const employmentType = inferEmploymentType(extractedTitle, rawDescription.slice(0, 400));
  const requiredExperience = extractExperiencePhrase(rawDescription);
  const graduationEligibilityWording = extractGraduationPhrase(rawDescription);
  const { requiredSkills, preferredSkills } = extractSkillsFromText(rawDescription);
  const salaryInfo = extractSalaryInfo(rawDescription, { isOfficialSource });
  const roleFitResult = inferRoleLane(extractedTitle, rawDescription);

  const safeUrl = /^https?:\/\//i.test(String(url || '').trim()) ? String(url).trim() : '';
  const evidenceCount = [extractedTitle, extractedCompany, locationInfo.normalizedLocation !== 'unknown' ? 'loc' : '', requiredSkills.length ? 'skills' : ''].filter(Boolean).length;
  const parserConfidence = evidenceCount >= 3 ? 'high' : evidenceCount >= 1 ? 'medium' : 'low';

  return {
    company: extractedCompany,
    title: extractedTitle,
    officialApplicationUrl: safeUrl,
    location: locationInfo.normalizedLocation,
    locationPriorityRank: locationInfo.priorityRank,
    locationTierLabel: locationInfo.tierLabel,
    workMode,
    employmentType,
    requiredExperience,
    graduationEligibilityWording,
    skills: requiredSkills,
    preferredSkills,
    salaryStatus: salaryInfo.salaryStatus,
    disclosedSalaryRange: salaryInfo.disclosedSalaryRange,
    salaryComponents: salaryInfo.components,
    salaryEvidence: salaryInfo.evidence,
    roleFitResult,
    rawDescription,
    parserConfidence
  };
}
