import { classifyJobEligibility } from './jobClassifier.js';
import { extractSkillsFromText } from './jobParser.js';

export const TARGET_ROLE_OPTIONS = [
  'Data Analyst',
  'Data Engineer',
  'Data Scientist',
  'Machine Learning Engineer',
  'Applied ML Engineer',
  'AI Engineer',
  'Business Analyst',
  'Software Engineer',
  'Backend Developer',
  'Graduate Engineer Trainee',
  'Graduate Trainee',
  'Associate Software Engineer',
  'Junior Data Scientist',
  'Junior Data Engineer'
];

export const DEFAULT_JOB_SEARCH_PROFILE = {
  education: 'B.Tech',
  graduationYear: 2027,
  experienceMinYears: 0,
  experienceMaxYears: 2,
  preferredCities: ['Bengaluru', 'Hyderabad', 'Pune', 'Mumbai'],
  allowNcrWide: false,
  allowRemoteIndia: true,
  excludedLocations: [],
  minSalaryLpa: 6,
  maxSalaryLpa: 15,
  targetRoles: [...TARGET_ROLE_OPTIONS],
  customRoleKeywords: [],
  excludedRoleKeywords: ['senior', 'staff', 'principal', 'director', 'vp', 'architect', 'manager'],
  employmentTypes: ['full_time', 'internship'],
  includeUndisclosedSalary: true,
  prioritize2027Graduates: true
};

export const DEFAULT_VERIFIED_CV_SUMMARY = {
  fullName: 'Anubhav',
  education: 'B.Tech Electronics and Computer Science (Graduating 2027, KIIT University)',
  experienceYears: 0,
  verifiedSkills: ['Python', 'SQL', 'Pandas', 'Scikit-learn', 'TensorFlow', 'Power BI', 'JavaScript', 'React', 'FastAPI', 'Git'],
  verifiedExperience: [
    'TSDPL industrial machine failure / delay analytics work (requires confidentiality review before public sharing)',
    'ML Development Cell',
    'Elevate Labs ETL pipeline experience'
  ],
  notes: 'Upload or paste your actual master CV locally to replace or enrich this starting profile. Never invent unlisted experience.'
};

export const CITY_ALIAS_RULES = [
  { canonical: 'Bengaluru', aliases: ['bengaluru', 'bangalore', 'blr'] },
  { canonical: 'Hyderabad', aliases: ['hyderabad', 'hyd'] },
  { canonical: 'Pune', aliases: ['pune'] },
  { canonical: 'Mumbai', aliases: ['mumbai', 'navi mumbai', 'thane'] },
  { canonical: 'Gurugram', aliases: ['gurugram', 'gurgaon'] },
  { canonical: 'Noida', aliases: ['noida', 'greater noida'] },
  { canonical: 'Delhi', aliases: ['new delhi', 'delhi'] },
  { canonical: 'Chennai', aliases: ['chennai', 'madras'] },
  { canonical: 'Kolkata', aliases: ['kolkata', 'calcutta'] },
  { canonical: 'Bhubaneswar', aliases: ['bhubaneswar'] }
];

export const ROLE_SYNONYM_MAP = {
  'Data Scientist': ['data scientist', 'junior data scientist', 'applied scientist', 'ds intern'],
  'Data Analyst': ['data analyst', 'bi analyst', 'product analyst', 'analytics analyst'],
  'Business Analyst': ['business analyst', 'decision analyst', 'operations analyst'],
  'AI/ML Engineer': ['ai engineer', 'ml engineer', 'machine learning engineer', 'applied ml', 'ai/ml'],
  'Machine Learning Engineer': ['machine learning engineer', 'ml engineer', 'applied ml engineer'],
  'Applied ML Engineer': ['applied ml', 'applied machine learning', 'ml engineer'],
  'AI Engineer': ['ai engineer', 'genai engineer', 'llm engineer', 'applied ai'],
  'Data Engineer': ['data engineer', 'etl engineer', 'analytics engineer', 'junior data engineer'],
  'Software Engineer': ['software engineer', 'sde', 'associate software engineer', 'software developer', 'graduate engineer trainee'],
  'Backend Developer': ['backend developer', 'backend engineer', 'python developer', 'api engineer'],
  'Graduate Engineer Trainee': ['graduate engineer trainee', 'get', 'graduate trainee', 'trainee engineer'],
  'Graduate Trainee': ['graduate trainee', 'management trainee', 'tech trainee'],
  'Associate Software Engineer': ['associate software engineer', 'ase', 'junior software engineer'],
  'Junior Data Scientist': ['junior data scientist', 'associate data scientist'],
  'Junior Data Engineer': ['junior data engineer', 'associate data engineer']
};

export const MATCH_CATEGORIES = [
  'Excellent Match',
  'Good Match',
  'Possible Match',
  'Low Match',
  'Not Eligible',
  'Needs Manual Review'
];

export function normalizeCityLocation(rawLocation = '', options = {}) {
  const raw = String(rawLocation || '').trim();
  const lower = raw.toLowerCase();
  if (!raw || lower === 'unknown' || lower === 'not specified' || lower === 'n/a') {
    return {
      raw,
      cities: [],
      isRemote: false,
      isHybrid: false,
      isOnSite: false,
      isIndiaWide: false,
      isUnknown: true,
      display: 'unknown'
    };
  }

  const isRemote = /\b(remote|wfh|work from home)\b/i.test(raw);
  const isHybrid = /\bhybrid\b/i.test(raw);
  const isOnSite = /\b(on-?site|in-?office)\b/i.test(raw);
  const isIndiaWide = /\b(pan[- ]?india|across india|anywhere in india)\b/i.test(raw) || /^india$/i.test(raw);
  const cities = [];

  for (const rule of CITY_ALIAS_RULES) {
    for (const alias of rule.aliases) {
      const re = new RegExp(`\\b${alias.replace(/\s+/g, '\\s+')}\\b`, 'i');
      if (re.test(lower)) {
        if (!cities.includes(rule.canonical)) cities.push(rule.canonical);
      }
    }
  }

  // Only treat generic "Delhi NCR" as Gurugram/Noida/Delhi when allowNcrWide is enabled
  if (/\bdelhi\s*ncr\b|\bncr\b/i.test(lower)) {
    if (!cities.includes('Delhi NCR')) cities.push('Delhi NCR');
    if (options.allowNcrWide) {
      for (const c of ['Delhi', 'Gurugram', 'Noida']) {
        if (!cities.includes(c)) cities.push(c);
      }
    }
  }

  return {
    raw,
    cities,
    isRemote,
    isHybrid,
    isOnSite,
    isIndiaWide: isIndiaWide || (isRemote && /\bindia\b/i.test(lower)),
    isUnknown: cities.length === 0 && !isRemote && !isIndiaWide && !/\bindia\b/i.test(lower),
    display: cities.length > 0 ? cities.join(', ') : isRemote ? 'Remote' : raw
  };
}

const USD_TO_INR_REF = 84.5; // Dated reference rate (2026-12-05) used only for indicative USD->LPA comparison

export function parseAndNormalizeSalary(text = '', disclosedSalaryRange = '') {
  const combined = `${disclosedSalaryRange || ''} ${text || ''}`.trim();
  if (!combined) {
    return {
      salaryMinLpa: null,
      salaryMaxLpa: null,
      currency: 'INR',
      period: 'unknown',
      disclosureStatus: 'undisclosed',
      fixedPayLpa: null,
      totalCtcLpa: null,
      summary: 'Undisclosed'
    };
  }

  // 1. INR LPA patterns: "6-15 LPA", "₹8 LPA", "8.5 - 12 lpa"
  const lpaMatch = combined.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:[-–—to]+\s*(\d+(?:\.\d+)?))?\s*lpa\b/i);
  if (lpaMatch) {
    const min = Number(lpaMatch[1]);
    const max = lpaMatch[2] ? Number(lpaMatch[2]) : min;
    const isFixed = /\bfixed\b/i.test(combined);
    return {
      salaryMinLpa: min,
      salaryMaxLpa: max,
      currency: 'INR',
      period: 'year',
      disclosureStatus: 'disclosed',
      fixedPayLpa: isFixed ? min : null,
      totalCtcLpa: max,
      summary: min === max ? `₹${min} LPA` : `₹${min}–${max} LPA`
    };
  }

  // 2. INR raw annual: "6,00,000 - 12,00,000 per annum"
  const annualInr = combined.match(/(?:₹|rs\.?|inr)\s*(\d[\d,]{4,})\s*(?:[-–—to]+\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]{4,}))?\s*(?:per\s*annum|p\.?a\.?|\/\s*year|yearly)/i);
  if (annualInr) {
    const min = +(Number(annualInr[1].replace(/,/g, '')) / 100000).toFixed(2);
    const max = annualInr[2] ? +(Number(annualInr[2].replace(/,/g, '')) / 100000).toFixed(2) : min;
    return {
      salaryMinLpa: min,
      salaryMaxLpa: max,
      currency: 'INR',
      period: 'year',
      disclosureStatus: 'disclosed',
      fixedPayLpa: null,
      totalCtcLpa: max,
      summary: min === max ? `₹${min} LPA` : `₹${min}–${max} LPA`
    };
  }

  // 3. Monthly stipend / salary: "₹50,000 - ₹80,000 / month"
  const monthlyInr = combined.match(/(?:₹|rs\.?|inr)\s*(\d[\d,]*)(?:\s*[-–—to]+\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*))?\s*(?:\/\s*|\s*per\s*|\s+)(?:month|mo|pm)\b/i);
  if (monthlyInr) {
    const mMin = Number(monthlyInr[1].replace(/,/g, ''));
    const mMax = monthlyInr[2] ? Number(monthlyInr[2].replace(/,/g, '')) : mMin;
    const minLpa = +((mMin * 12) / 100000).toFixed(2);
    const maxLpa = +((mMax * 12) / 100000).toFixed(2);
    return {
      salaryMinLpa: minLpa,
      salaryMaxLpa: maxLpa,
      currency: 'INR',
      period: 'month',
      disclosureStatus: 'disclosed',
      fixedPayLpa: null,
      totalCtcLpa: null,
      summary: mMin === mMax ? `₹${mMin.toLocaleString('en-IN')}/mo (~₹${minLpa} LPA)` : `₹${mMin.toLocaleString('en-IN')}–${mMax.toLocaleString('en-IN')}/mo (~₹${minLpa}–${maxLpa} LPA)`
    };
  }

  // 4. USD annual: "$80,000 - $110,000" (retain USD, indicate reference conversion)
  const usdMatch = combined.match(/\$\s*(\d[\d,]{3,})\s*(?:[-–—to]+\s*\$?\s*(\d[\d,]{3,}))?/);
  if (usdMatch) {
    const uMin = Number(usdMatch[1].replace(/,/g, ''));
    const uMax = usdMatch[2] ? Number(usdMatch[2].replace(/,/g, '')) : uMin;
    return {
      salaryMinLpa: +((uMin * USD_TO_INR_REF) / 100000).toFixed(1),
      salaryMaxLpa: +((uMax * USD_TO_INR_REF) / 100000).toFixed(1),
      currency: 'USD',
      period: 'year',
      disclosureStatus: 'disclosed',
      fixedPayLpa: null,
      totalCtcLpa: null,
      summary: uMin === uMax ? `$${uMin.toLocaleString('en-US')}/yr` : `$${uMin.toLocaleString('en-US')}–$${uMax.toLocaleString('en-US')}/yr`
    };
  }

  return {
    salaryMinLpa: null,
    salaryMaxLpa: null,
    currency: 'INR',
    period: 'unknown',
    disclosureStatus: 'undisclosed',
    fixedPayLpa: null,
    totalCtcLpa: null,
    summary: 'Undisclosed'
  };
}

export function extractExperienceBounds(text = '') {
  const str = String(text || '');
  const rangeMatch = str.match(/\b(\d{1,2})\s*[-–to]+\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/i);
  if (rangeMatch) {
    return { minYears: Number(rangeMatch[1]), maxYears: Number(rangeMatch[2]) };
  }
  const plusMatch = str.match(/\b(\d{1,2})\s*\+\s*(?:years?|yrs?)\b/i);
  if (plusMatch) {
    return { minYears: Number(plusMatch[1]), maxYears: null };
  }
  if (/\b(fresher|fresh\s+graduate|2027\s+batch|2027\s+graduate|entry[- ]level|graduate\s+trainee)\b/i.test(str)) {
    return { minYears: 0, maxYears: 1 };
  }
  return { minYears: null, maxYears: null };
}

export function classifyRoleMatch(title = '', description = '', targetRoles = DEFAULT_JOB_SEARCH_PROFILE.targetRoles, customKeywords = []) {
  const titleLower = String(title || '').toLowerCase();
  const descLower = String(description || '').toLowerCase();
  const matchedRoles = [];

  for (const role of targetRoles || []) {
    const roleLower = role.toLowerCase();
    const syns = ROLE_SYNONYM_MAP[role] || [roleLower];
    const inTitle = syns.some((s) => titleLower.includes(s));
    const inDesc = syns.some((s) => descLower.includes(s));
    if (inTitle || inDesc) {
      matchedRoles.push({ role, strength: inTitle ? 'direct' : 'adjacent' });
    }
  }

  for (const kw of customKeywords || []) {
    const clean = String(kw || '').trim().toLowerCase();
    if (clean && (titleLower.includes(clean) || descLower.includes(clean))) {
      matchedRoles.push({ role: kw, strength: 'custom' });
    }
  }

  const directHit = matchedRoles.some((r) => r.strength === 'direct' || r.strength === 'custom');
  return {
    matchedRoles,
    points: directHit ? 25 : matchedRoles.length > 0 ? 16 : 0,
    reason: directHit
      ? `Direct target role match: ${matchedRoles.map((r) => r.role).slice(0, 3).join(', ')}`
      : matchedRoles.length > 0
        ? `Adjacent role overlap: ${matchedRoles.map((r) => r.role).slice(0, 2).join(', ')}`
        : 'Title/JD does not clearly match selected target roles'
  };
}

/**
 * Evaluates a job against the candidate's search profile + verified CV & projects.
 * Separates hard eligibility failures from the 0-100 suitability score.
 */
export function evaluateJobAgainstProfile(
  job = {},
  {
    profile = DEFAULT_JOB_SEARCH_PROFILE,
    cvProfile = DEFAULT_VERIFIED_CV_SUMMARY,
    projects = [],
    settings = {}
  } = {}
) {
  const jdText = job.jobDescription || '';
  const combinedText = `${job.title || ''}\n${job.requiredExperience || ''}\n${jdText}`;
  const loc = normalizeCityLocation(job.location, { allowNcrWide: Boolean(profile.allowNcrWide) });
  const salary = parseAndNormalizeSalary(combinedText, job.disclosedSalaryRange);
  const expBounds = extractExperienceBounds(combinedText);
  const gate2Elig = classifyJobEligibility(
    { title: job.title, description: jdText, location: job.location, employmentType: job.employmentType },
    settings
  );

  const hardFailures = [];
  const reviewReasons = [];

  // Hard rule 1: Experience / Seniority
  const isSeniorTitle = /\b(senior|sr\.|staff|principal|lead|manager|director|architect|iii|iv)\b/i.test(job.title || '');
  if (gate2Elig.label === 'senior' || gate2Elig.label === 'not_eligible' || isSeniorTitle) {
    hardFailures.push(`Senior or ineligible role (${gate2Elig.matchedText || job.title})`);
  } else if (expBounds.minYears !== null && expBounds.minYears > (profile.experienceMaxYears ?? 2)) {
    hardFailures.push(`Requires ${expBounds.minYears}+ years experience (exceeds ${profile.experienceMaxYears ?? 2} yr fresher band)`);
  }

  // Hard rule 2: Location exclusion or non-matching non-India location
  const prefCitiesLower = new Set((profile.preferredCities || []).map((c) => c.toLowerCase()));
  const excludedLower = new Set((profile.excludedLocations || []).map((c) => c.toLowerCase()));
  if (loc.cities.some((c) => excludedLower.has(c.toLowerCase()))) {
    hardFailures.push(`Location matches excluded city (${loc.display})`);
  } else if (!loc.isUnknown && !loc.isIndiaWide && !(loc.isRemote && profile.allowRemoteIndia)) {
    const cityMatched = loc.cities.some((c) => prefCitiesLower.has(c.toLowerCase()));
    if (prefCitiesLower.size > 0 && !cityMatched && !/\bindia\b/i.test(loc.raw)) {
      hardFailures.push(`Outside preferred cities/India (${loc.display})`);
    }
  }
  if (loc.isUnknown) {
    reviewReasons.push('Location undisclosed — confirm city/remote');
  }

  // Hard rule 3: Salary below minimum when explicitly disclosed
  if (
    salary.disclosureStatus === 'disclosed' &&
    salary.salaryMaxLpa !== null &&
    profile.minSalaryLpa &&
    salary.salaryMaxLpa < Number(profile.minSalaryLpa)
  ) {
    hardFailures.push(`Disclosed pay (${salary.summary}) below ₹${profile.minSalaryLpa} LPA minimum`);
  } else if (salary.disclosureStatus === 'undisclosed') {
    reviewReasons.push('Salary undisclosed — confirm CTC with recruiter');
  }

  // 1. Role relevance (25)
  const roleRes = classifyRoleMatch(job.title, jdText, profile.targetRoles, profile.customRoleKeywords);

  // 2. Skills match (25)
  const parsedSkills = extractSkillsFromText(combinedText);
  const jobSkills = [...new Set([...(job.skills || []), ...parsedSkills.requiredSkills])];
  const candidateSkills = new Set(
    (cvProfile?.verifiedSkills || DEFAULT_VERIFIED_CV_SUMMARY.verifiedSkills).map((s) => s.toLowerCase())
  );
  const matchedSkills = jobSkills.filter((s) => candidateSkills.has(s.toLowerCase()));
  const missingSkills = jobSkills.filter((s) => !candidateSkills.has(s.toLowerCase()));
  const skillRatio = jobSkills.length > 0 ? matchedSkills.length / jobSkills.length : 0.4;
  const skillsPoints = jobSkills.length > 0 ? Math.round(skillRatio * 25) : 10;

  // 3. Fresher eligibility (20)
  let eligPoints = 10;
  if (hardFailures.length > 0) eligPoints = 0;
  else if (gate2Elig.label === 'eligible' || gate2Elig.label === 'likely_eligible') eligPoints = 20;
  else if (gate2Elig.label === 'internship_ppo_verified') eligPoints = 16;
  else if (gate2Elig.label === 'unclear') eligPoints = 10;

  // 4. Location preference (10)
  let locationPoints = 0;
  if (loc.cities.some((c) => prefCitiesLower.has(c.toLowerCase()))) locationPoints = 10;
  else if ((loc.isRemote && profile.allowRemoteIndia) || loc.isIndiaWide) locationPoints = 8;
  else if (loc.isUnknown) locationPoints = 4;

  // 5. Salary suitability (10)
  let salaryPoints = 5; // neutral when undisclosed
  if (salary.disclosureStatus === 'disclosed' && salary.salaryMaxLpa !== null) {
    if (salary.salaryMaxLpa >= (profile.minSalaryLpa || 6)) salaryPoints = 10;
    else salaryPoints = 0;
  }

  // 6. Project relevance (10)
  const projectList = (projects || []).filter((p) => p.decision !== 'archive');
  const relevantProjects = projectList.filter((p) => {
    const stack = (p.techStack || []).concat(p.primaryLanguage ? [p.primaryLanguage] : []);
    return stack.some((t) => combinedText.toLowerCase().includes(String(t).toLowerCase()));
  });
  const projectPoints = relevantProjects.length >= 2 ? 10 : relevantProjects.length === 1 ? 6 : 3;

  const matchScore = Math.max(
    0,
    Math.min(100, roleRes.points + skillsPoints + eligPoints + locationPoints + salaryPoints + projectPoints)
  );

  let matchCategory = 'Possible Match';
  let recommendation = 'Review';
  if (hardFailures.length > 0) {
    matchCategory = 'Not Eligible';
    recommendation = 'Skip';
  } else if (matchScore >= 80 && reviewReasons.length === 0) {
    matchCategory = 'Excellent Match';
    recommendation = 'Apply';
  } else if (matchScore >= 80) {
    matchCategory = 'Good Match';
    recommendation = 'Apply';
  } else if (matchScore >= 65) {
    matchCategory = 'Good Match';
    recommendation = 'Apply';
  } else if (matchScore >= 45) {
    matchCategory = reviewReasons.length > 0 ? 'Needs Manual Review' : 'Possible Match';
    recommendation = 'Review';
  } else {
    matchCategory = 'Low Match';
    recommendation = 'Skip';
  }

  return {
    eligible: hardFailures.length === 0,
    hardFailures,
    reviewReasons,
    matchScore,
    matchCategory,
    recommendation,
    breakdown: {
      roleRelevance: roleRes.points,
      skillsMatch: skillsPoints,
      fresherEligibility: eligPoints,
      locationFit: locationPoints,
      salaryFit: salaryPoints,
      projectRelevance: projectPoints
    },
    matchedSkills,
    missingSkills,
    relevantProjects: relevantProjects.map((p) => p.name).slice(0, 4),
    normalizedLocation: loc,
    normalizedSalary: salary,
    experienceBounds: expBounds,
    reasons: [
      roleRes.reason,
      matchedSkills.length > 0
        ? `Matched skills (${matchedSkills.length}): ${matchedSkills.join(', ')}`
        : 'Limited explicit skill keyword overlap',
      ...hardFailures,
      ...reviewReasons
    ]
  };
}

/**
 * Deterministic local draft generator (used when Ollama is unavailable or as structured baseline).
 * Never invents skills, dates, CGPA, or unlisted experience.
 */
export function buildDeterministicApplicationDrafts(
  job = {},
  cvProfile = DEFAULT_VERIFIED_CV_SUMMARY,
  projects = []
) {
  const evalRes = evaluateJobAgainstProfile(job, { cvProfile, projects });
  const verifiedSkills = cvProfile?.verifiedSkills || DEFAULT_VERIFIED_CV_SUMMARY.verifiedSkills;
  const matched = evalRes.matchedSkills.length > 0 ? evalRes.matchedSkills : verifiedSkills.slice(0, 4);
  const topProjects = (projects || [])
    .filter((p) => p.tier === 1 || p.resumeReady || evalRes.relevantProjects.includes(p.name))
    .slice(0, 3)
    .map((p) => p.name);

  const projectPhrase = topProjects.length > 0 ? topProjects.join(', ') : 'PlacementDashboard, ResumeIQ, Machine Failure Prediction';

  return {
    source: 'deterministic_fallback',
    requiresUserReview: true,
    cvFocusBullets: [
      `Highlight verified education: ${cvProfile?.education || DEFAULT_VERIFIED_CV_SUMMARY.education}.`,
      `Emphasize matched technical stack: ${matched.join(', ')}.`,
      `Feature verifiable portfolio projects: ${projectPhrase} (include only audited metrics).`,
      ...(evalRes.missingSkills.length > 0
        ? [`Gap note (do NOT claim on resume unless verified): ${evalRes.missingSkills.slice(0, 5).join(', ')}.`]
        : [])
    ],
    coverLetterDraft: [
      `Dear ${job.company || 'Hiring'} Team,`,
      '',
      `I am writing to apply for the ${job.title || 'entry-level'} position at ${job.company || 'your company'}. As a ${cvProfile?.education || 'B.Tech Electronics and Computer Science student graduating in 2027'}, I have built practical experience with ${matched.join(', ')}.`,
      '',
      `My background includes work on ${projectPhrase}, alongside verified experience in ${(cvProfile?.verifiedExperience || DEFAULT_VERIFIED_CV_SUMMARY.verifiedExperience).slice(0, 2).join(' and ')}.`,
      '',
      `Thank you for your consideration. I would welcome the opportunity to discuss how my skills align with your team.`,
      '',
      `Sincerely,`,
      `${cvProfile?.fullName || 'Anubhav'} [Review & verify all details before sending]`
    ].join('\n'),
    outreachDraft: `Hi [Name], I'm a 2027 B.Tech ECS student with hands-on projects in ${matched.slice(0, 3).join(', ')} (${projectPhrase}). I noticed the ${job.title || ''} opening at ${job.company || ''} and would appreciate any referral advice or guidance. Thank you!`,
    qaDrafts: [
      {
        question: 'Why are you interested in this role?',
        answerDraft: `It aligns directly with my verified work in ${matched.slice(0, 4).join(', ')} and projects (${projectPhrase}).`
      },
      {
        question: 'What is your availability / graduation timeline?',
        answerDraft: `Graduating in 2027 (B.Tech ECS). Confirm exact joining flexibility against the posting terms.`
      }
    ]
  };
}
