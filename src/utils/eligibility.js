/**
 * Eligibility Engine — Gate 1 (minimal 6 rules) & Gate 2 (full precedence engine)
 * Precedence (§6.2): explicit exclusion > explicit inclusion > experience wording > unclear.
 * Eligibility and compensation remain strictly separate (§6.4).
 */

const GATE1_RULES = [
  {
    id: 'graduated_2024_2026',
    pattern: /graduated\s*2024\s*[–—-]\s*2026/i,
    result: 'likely_ineligible',
    category: 'explicit_exclusion',
    explanation: 'Explicitly excludes 2027'
  },
  {
    id: 'three_plus_years',
    pattern: /3\+\s*years(?:\s+required)?/i,
    result: 'likely_ineligible',
    category: 'experience_wording',
    explanation: 'Not an entry-level requirement'
  },
  {
    id: 'batch_2027',
    pattern: /\b2027\s+batch\b/i,
    result: 'likely_eligible',
    category: 'explicit_inclusion',
    explanation: "Explicitly includes the user's graduation batch"
  },
  {
    id: 'graduates_2027',
    pattern: /\b2027\s+graduates\b/i,
    result: 'likely_eligible',
    category: 'explicit_inclusion',
    explanation: 'Explicit graduation-year match'
  },
  {
    id: 'final_year_students',
    pattern: /\bfinal[-\s]+year\s+students\b/i,
    result: 'likely_eligible',
    category: 'explicit_inclusion',
    explanation: 'Explicitly includes final-year candidates'
  },
  {
    id: 'freshers',
    pattern: /\bfreshers?\b/i,
    result: 'likely_eligible',
    category: 'explicit_inclusion',
    explanation: 'Fresher wording, subject to other requirements'
  }
];

export function evaluateGate1Eligibility(jobDescription) {
  const text = typeof jobDescription === 'string' ? jobDescription : '';
  const matches = [];

  for (const rule of GATE1_RULES) {
    const m = text.match(rule.pattern);
    if (m) {
      matches.push({ rule, matchedText: m[0] });
    }
  }

  if (matches.length === 0) {
    return {
      result: 'unclear',
      ruleApplied: null,
      matchedText: '',
      explanation: 'None of the six Gate 1 eligibility phrases matched. Human confirmation required.',
      provisional: true,
      conflictingMatches: []
    };
  }

  const primary = matches[0];
  const conflictingMatches = matches
    .slice(1)
    .filter((m) => m.rule.result !== primary.rule.result)
    .map((m) => ({
      ruleId: m.rule.id,
      matchedText: m.matchedText,
      result: m.rule.result
    }));

  return {
    result: primary.rule.result,
    ruleApplied: primary.rule.id,
    matchedText: primary.matchedText,
    explanation: primary.rule.explanation,
    provisional: true,
    conflictingMatches
  };
}

/**
 * Evaluates joining-after-graduation compatibility (§6.4).
 * Does not mark immediate-joining jobs ineligible automatically; explains conflicts cleanly.
 */
export function evaluateJoiningCondition(text, settings = {}) {
  const afterGradMatch = text.match(/\bjoining\s+after\s+graduation(?:\s+in\s+\w+\s+\d{4})?\b|\bjoin\s+after\s+(?:june|july|may)\s*2027\b/i);
  if (afterGradMatch) {
    return {
      joiningAfterGraduation: 'true',
      matchedText: afterGradMatch[0],
      conflictNote: ''
    };
  }

  const beforeGradMatch = text.match(/\bjoin(?:ing)?\s+(?:in\s+)?(?:jan|january|feb|february|mar|march|apr|april)\s*2027\b|\bjoining\s+before\s+graduation\b/i);
  if (beforeGradMatch) {
    const gradDate = settings.confirmedGraduationDate || 'expected mid-2027 graduation';
    return {
      joiningAfterGraduation: 'false',
      matchedText: beforeGradMatch[0],
      conflictNote: `JD mentions "${beforeGradMatch[0]}", which conflicts with ${gradDate}. Confirm whether post-graduation joining or final-semester leave is permitted.`
    };
  }

  const immediateMatch = text.match(/\bimmediate\s+join(?:ing|ers?)(?:\s+required|\s+preferred)?\b|\bjoin\s+immediately\b/i);
  if (immediateMatch) {
    const gradDate = settings.confirmedGraduationDate || '2027 graduation';
    return {
      joiningAfterGraduation: 'false',
      matchedText: immediateMatch[0],
      conflictNote: `JD mentions "${immediateMatch[0]}", which may conflict with ${gradDate}. Ask recruiter whether joining can wait until graduation.`
    };
  }

  return {
    joiningAfterGraduation: 'unknown',
    matchedText: '',
    conflictNote: ''
  };
}

function yearRangeIncludes(startYear, endYear, targetYear) {
  return targetYear >= startYear && targetYear <= endYear;
}

/**
 * Full Gate 2 Eligibility Engine (§6.2, §6.3, §6.4).
 * Precedence:
 *   1. Explicit exclusion
 *   2. Explicit inclusion
 *   3. Experience wording
 *   4. Unclear
 * Also checks CGPA, backlog, degree, and joining conditions separately.
 */
export function evaluateGate2Eligibility(jobDescription, settings = {}) {
  const text = typeof jobDescription === 'string' ? jobDescription : '';
  const targetYear = Number(settings.graduationYear) || 2027;
  const missingUserInfo = [];
  const humanConfirmations = [];
  const conflictingTexts = [];

  if (!settings.currentCgpa) missingUserInfo.push('Confirmed CGPA');
  if (!settings.hasActiveBacklogs || settings.hasActiveBacklogs === 'unknown') {
    missingUserInfo.push('Confirmed backlog status');
  }
  if (!settings.confirmedGraduationDate) missingUserInfo.push('Confirmed graduation date');
  if (!settings.degreeTitle) missingUserInfo.push('Confirmed degree title');

  // 1. Collect explicit exclusions & explicit inclusions & experience matches
  const exclusions = [];
  const inclusions = [];
  const experienceMatches = [];

  // Explicit negation of targetYear (e.g. "Not open to 2027", "2027 batch not eligible")
  const negYearRe = new RegExp(
    `(?:not\\s+open\\s+to|not\\s+eligible\\s+for|excluding|except)\\s+(?:the\\s+)?${targetYear}(?:\\s+(?:batch|graduates?))?|${targetYear}\\s+(?:batch|graduates?)\\s+(?:are\\s+)?not\\s+eligible`,
    'i'
  );
  const negYearMatch = text.match(negYearRe);
  if (negYearMatch) {
    exclusions.push({
      ruleId: 'explicit_exclusion_target_year',
      matchedText: negYearMatch[0],
      explanation: `Explicitly excludes ${targetYear} graduates.`
    });
  }

  // Explicit year range or batch list excluding targetYear (e.g. "Graduated 2024-2026", "2025 or 2026 batch", "2026 batch only")
  const rangeMatch = text.match(/(?:recent\s+graduates?|graduated|graduates?|batch(?:es)?|class\s+of|passing\s+out)?\s*\(?\s*(202\d)\s*(?:[–—-]|to|or|and|,|\/)\s*(202\d)\s*\)?(?:\s*(?:batch|graduates?|only))?/i);
  if (rangeMatch) {
    const y1 = Number(rangeMatch[1]);
    const y2 = Number(rangeMatch[2]);
    const low = Math.min(y1, y2);
    const high = Math.max(y1, y2);
    if (yearRangeIncludes(low, high, targetYear)) {
      inclusions.push({
        ruleId: 'explicit_inclusion_year_range',
        matchedText: rangeMatch[0].trim(),
        explanation: `Year range (${low}–${high}) explicitly includes ${targetYear}.`
      });
    } else {
      exclusions.push({
        ruleId: 'explicit_exclusion_prior_range',
        matchedText: rangeMatch[0].trim(),
        explanation: `Batch/graduation range (${low}–${high}) explicitly excludes ${targetYear}.`
      });
    }
  }

  const singleYearOnlyRe = /\b(202[0-6])\s*(?:batch|graduates?)\s*only\b|\bonly\s*(?:for\s*)?(202[0-6])\s*(?:batch|graduates?)\b/i;
  const singleYearOnlyMatch = text.match(singleYearOnlyRe);
  if (singleYearOnlyMatch) {
    const exclYear = singleYearOnlyMatch[1] || singleYearOnlyMatch[2];
    if (Number(exclYear) !== targetYear) {
      exclusions.push({
        ruleId: 'explicit_exclusion_single_prior_year',
        matchedText: singleYearOnlyMatch[0],
        explanation: `Restricted to ${exclYear}; excludes ${targetYear}.`
      });
    }
  }

  // Explicit inclusions for 2027
  const targetYearMatch = text.match(
    new RegExp(`\\b${targetYear}\\s*(?:batch|graduates?|passouts?|passing\\s+out)\\b|\\bbatch\\s+of\\s+${targetYear}\\b`, 'i')
  );
  if (targetYearMatch && !negYearMatch) {
    inclusions.push({
      ruleId: 'explicit_inclusion_2027',
      matchedText: targetYearMatch[0],
      explanation: `Explicitly includes ${targetYear} batch/graduates.`
    });
  }

  const finalYearMatch = text.match(/\bfinal[-\s]+year\s+students\b/i);
  if (finalYearMatch) {
    inclusions.push({
      ruleId: 'explicit_inclusion_final_year',
      matchedText: finalYearMatch[0],
      explanation: 'Explicitly includes final-year students.'
    });
  }

  const currentStudentMatch = text.match(/\bcurrent\s+students\s+only\b|\bcurrently\s+enrolled\s+students\b/i);
  if (currentStudentMatch) {
    inclusions.push({
      ruleId: 'explicit_inclusion_current_students',
      matchedText: currentStudentMatch[0],
      explanation: 'Applies to currently enrolled students prior to graduation.'
    });
    humanConfirmations.push('Confirm whether this opening is a full-time conversion path or internship.');
  }

  const freshersMatch = text.match(/\bfreshers?\b|\bentry[-\s]+level\b/i);
  if (freshersMatch) {
    inclusions.push({
      ruleId: 'explicit_inclusion_freshers',
      matchedText: freshersMatch[0],
      explanation: 'Fresher / entry-level wording matches profile, subject to batch & academic criteria.'
    });
  }

  const anyGraduateMatch = text.match(/\bany\s+graduate\b|\bgraduates?\s+welcome\b/i);
  if (anyGraduateMatch && !negYearMatch) {
    // "Any graduate" alone without batch year needs confirmation for pre-graduation 2027 candidates
    if (!targetYearMatch && !finalYearMatch && !rangeMatch) {
      humanConfirmations.push(`"${anyGraduateMatch[0]}" does not state whether 2027 pre-graduation students can apply.`);
    } else {
      inclusions.push({
        ruleId: 'generic_graduates_welcome',
        matchedText: anyGraduateMatch[0],
        explanation: 'Mentions graduates welcome.'
      });
    }
  }

  // 3. Experience wording
  const zeroToTwoMatch = text.match(/\b0\s*[–—-]\s*[12]\s*years?(?:\s+of\s+experience)?\b/i);
  if (zeroToTwoMatch) {
    experienceMatches.push({
      ruleId: 'experience_0_to_2',
      matchedText: zeroToTwoMatch[0],
      result: 'unclear',
      explanation: `"${zeroToTwoMatch[0]}" alone does not confirm 2027 graduation-batch eligibility.`
    });
  }

  const minYearsMatch = text.match(/(?:minimum(?:\s+of)?\s+|at\s+least\s+)?(\d+)\s*\+?\s*years?(?:\s+of)?\s+(?:relevant\s+|full[-\s]*time\s+|work\s+|industry\s+)?experience(?:\s+required)?|\b(\d+)\+\s*years(?:\s+required)?/i);
  if (minYearsMatch && !zeroToTwoMatch) {
    const yrs = Number(minYearsMatch[1] || minYearsMatch[2]);
    if (yrs >= 1) {
      experienceMatches.push({
        ruleId: yrs >= 3 ? 'experience_3_plus_years' : 'experience_1_to_2_years',
        matchedText: minYearsMatch[0],
        result: 'likely_ineligible',
        explanation: `Requires ${yrs}+ year(s) of experience, which exceeds a fresher 2027 graduate profile.`
      });
    }
  }

  // Track conflicting statements if both exclusions and inclusions exist
  if (exclusions.length > 0 && inclusions.length > 0) {
    inclusions.forEach((inc) => conflictingTexts.push(inc.matchedText));
  }
  if (exclusions.length === 0 && inclusions.length > 0 && experienceMatches.some((e) => e.result === 'likely_ineligible')) {
    experienceMatches.forEach((exp) => conflictingTexts.push(exp.matchedText));
  }

  // 4. Separate attribute checks: Degree, CGPA, Backlogs, Joining
  let attributeBlock = null; // { result, ruleId, matchedText, explanation }
  let attributeUnclear = null;

  // Degree check
  const degreeOnlyMatch = text.match(/\b(?:b\.?\s*tech|b\.?\s*e\.?|mca|m\.?\s*tech)?\s*(?:computer\s+science|cse)\s+only\b/i);
  if (degreeOnlyMatch) {
    const deg = String(settings.degreeTitle || '').toLowerCase();
    if (!deg) {
      attributeUnclear = {
        ruleId: 'degree_unknown',
        matchedText: degreeOnlyMatch[0],
        explanation: `Degree restriction "${degreeOnlyMatch[0]}" requires confirmed degree title.`
      };
    } else if (!/\bcomputer\s+science\b|\bcse\b/.test(deg) || /electronics/.test(deg)) {
      humanConfirmations.push(`JD states "${degreeOnlyMatch[0]}"; verify whether Electronics and Computer Science (ECS) is accepted.`);
      attributeBlock = {
        ruleId: 'degree_restriction_mismatch',
        matchedText: degreeOnlyMatch[0],
        result: 'likely_ineligible',
        explanation: `Restricted to "${degreeOnlyMatch[0]}"; candidate degree is "${settings.degreeTitle}".`
      };
    }
  }

  // CGPA check
  const cgpaMatch = text.match(/(?:minimum|min\.?|at\s+least)?\s*(\d(?:\.\d{1,2})?)\s*(?:\+\s*)?cgpa|\bcgpa\s*(?:>=|≥|of|above|minimum)?\s*(\d(?:\.\d{1,2})?)/i);
  if (cgpaMatch) {
    const cutoff = Number(cgpaMatch[1] || cgpaMatch[2]);
    const userCgpa = settings.currentCgpa === '' || settings.currentCgpa === null || settings.currentCgpa === undefined
      ? null
      : Number(settings.currentCgpa);
    if (userCgpa === null || Number.isNaN(userCgpa)) {
      attributeUnclear = attributeUnclear || {
        ruleId: 'cgpa_cutoff_user_unknown',
        matchedText: cgpaMatch[0],
        explanation: `JD requires ${cutoff} CGPA, but user CGPA is unconfirmed.`
      };
    } else if (userCgpa < cutoff) {
      attributeBlock = attributeBlock || {
        ruleId: 'cgpa_cutoff_not_met',
        matchedText: cgpaMatch[0],
        result: 'not_eligible',
        explanation: `JD requires ${cutoff} CGPA; confirmed CGPA is ${userCgpa}.`
      };
    }
  }

  // Backlog check
  const noBacklogMatch = text.match(/\bno\s+(?:active\s+|current\s+|standing\s+)?backlogs?\b|\bzero\s+backlogs?\b/i);
  if (noBacklogMatch) {
    const active = String(settings.hasActiveBacklogs ?? 'unknown');
    if (active === 'unknown') {
      attributeUnclear = attributeUnclear || {
        ruleId: 'backlog_status_unknown',
        matchedText: noBacklogMatch[0],
        explanation: `JD requires "${noBacklogMatch[0]}", but user backlog status is unknown.`
      };
    } else if (active === 'true') {
      attributeBlock = attributeBlock || {
        ruleId: 'active_backlog_excluded',
        matchedText: noBacklogMatch[0],
        result: 'not_eligible',
        explanation: `JD requires "${noBacklogMatch[0]}", and active backlogs are marked true.`
      };
    }
  }

  // Joining check (§6.4)
  const joining = evaluateJoiningCondition(text, settings);
  if (joining.conflictNote) {
    humanConfirmations.push(joining.conflictNote);
  }

  // Final precedence resolution:
  // 1. Explicit exclusion > 2. Explicit inclusion > 3. Experience wording > 4. Unclear
  let finalResult = 'unclear';
  let ruleApplied = null;
  let matchedText = '';
  let explanation = 'No batch/graduation requirement stated. Human confirmation required.';

  if (exclusions.length > 0) {
    const ex = exclusions[0];
    finalResult = 'not_eligible';
    ruleApplied = ex.ruleId;
    matchedText = ex.matchedText;
    explanation = ex.explanation;
  } else if (attributeBlock && attributeBlock.result === 'not_eligible') {
    finalResult = 'not_eligible';
    ruleApplied = attributeBlock.ruleId;
    matchedText = attributeBlock.matchedText;
    explanation = attributeBlock.explanation;
  } else if (experienceMatches.some((e) => e.result === 'likely_ineligible')) {
    // Unless explicitly overridden? Wait: §6.2: explicit inclusion > experience wording ONLY if batch matches,
    // EXCEPT "3+ years required" is likely_ineligible for a fresher profile even if generic "Freshers" or no batch was mentioned.
    const exp = experienceMatches.find((e) => e.result === 'likely_ineligible');
    if (inclusions.length > 0 && targetYearMatch) {
      // Genuine 2027 batch tag conflicts with 1+ years wording -> mark likely_ineligible or unclear with conflict
      conflictingTexts.push(inclusions[0].matchedText);
      finalResult = 'likely_ineligible';
      ruleApplied = exp.ruleId;
      matchedText = exp.matchedText;
      explanation = `${exp.explanation} Conflicting batch mention requires verification.`;
    } else {
      finalResult = 'likely_ineligible';
      ruleApplied = exp.ruleId;
      matchedText = exp.matchedText;
      explanation = exp.explanation;
    }
  } else if (attributeBlock) {
    finalResult = attributeBlock.result;
    ruleApplied = attributeBlock.ruleId;
    matchedText = attributeBlock.matchedText;
    explanation = attributeBlock.explanation;
  } else if (attributeUnclear) {
    finalResult = 'unclear';
    ruleApplied = attributeUnclear.ruleId;
    matchedText = attributeUnclear.matchedText;
    explanation = attributeUnclear.explanation;
  } else if (joining.joiningAfterGraduation === 'false') {
    finalResult = 'unclear';
    ruleApplied = 'joining_date_conflict';
    matchedText = joining.matchedText;
    explanation = joining.conflictNote;
  } else if (inclusions.length > 0) {
    const inc = inclusions[0];
    finalResult = 'likely_eligible';
    ruleApplied = inc.ruleId;
    matchedText = inc.matchedText;
    explanation = inc.explanation;
  } else if (experienceMatches.length > 0) {
    const exp = experienceMatches[0];
    finalResult = exp.result;
    ruleApplied = exp.ruleId;
    matchedText = exp.matchedText;
    explanation = exp.explanation;
  } else if (anyGraduateMatch) {
    finalResult = 'unclear';
    ruleApplied = 'any_graduate_unconfirmed_batch';
    matchedText = anyGraduateMatch[0];
    explanation = `"${anyGraduateMatch[0]}" does not specify whether 2027 graduates prior to degree completion are eligible.`;
  }

  return {
    result: finalResult,
    ruleApplied,
    matchedText,
    explanation,
    conflictingText: conflictingTexts.join(' | '),
    missingUserInfo,
    humanConfirmations,
    joiningAfterGraduation: joining.joiningAfterGraduation,
    provisional: false
  };
}

export function inferRoleLane(title = '', description = '') {
  const combined = `${title} ${description}`.toLowerCase();
  if (/data\s*analy|business\s*analy|bi\s*analy|analytics/i.test(combined)) return 'Data Analytics';
  if (/data\s*engineer|etl|spark|airflow|pipeline|warehouse/i.test(combined)) return 'Data Engineering';
  if (/machine\s*learning|ml\s*engineer|applied\s*ml|data\s*scien|ai\s*engineer|nlp/i.test(combined)) return 'Applied Machine Learning';
  if (/backend|api\s*engineer|server[-\s]*side|fastapi|node|django/i.test(combined)) return 'Backend Development';
  if (/solutions?\s*engineer|sales\s*engineer|implementation/i.test(combined)) return 'Solutions Engineering';
  if (/\bqa\b|quality\s*assurance|test\s*engineer|sdet|industrial|automation|embedded/i.test(combined)) return 'QA and Industrial Technology';
  if (/software|sde|developer|full[-\s]*stack|engineer/i.test(combined)) return 'Software Engineering';
  return 'Other';
}
