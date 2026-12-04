import { describe, expect, it } from 'vitest';
import { createApplication, createJob } from '../../src/domain/canonicalModel';
import { buildTop10JobsToday, scoreJobForShortlist } from '../../src/domain/jobScoring';
import { buildRolePrepChecklist, inferRoleFamilyWithConfidence } from '../../src/domain/rolePrep';

describe('Unit 06 — Explainable Top 10 scoring weights, boundaries & exclusions', () => {
  const now = new Date('2026-12-05T12:00:00Z');
  const confirmedSettings = {
    minCompensationLpa: 7,
    verifiedSkills: ['Python', 'SQL', 'Pandas']
  };

  it('orders eligibility, location, and 48-hour freshness boundaries deterministically', () => {
    const base = {
      company: 'Razorpay',
      title: 'Data Analyst',
      roleFamily: 'Data/AI',
      sourceType: 'api_fed',
      verificationLevel: 'auto_verified',
      skills: ['Python', 'SQL'],
      salaryStatus: 'employer-provided',
      disclosedSalaryRange: '₹9 LPA',
      lastConfirmedActive: '2026-12-05T10:00:00Z'
    };

    const sElig = scoreJobForShortlist(createJob({ ...base, location: 'Bengaluru', eligibilityResult: 'eligible' }), { settings: confirmedSettings, now });
    const sLikely = scoreJobForShortlist(createJob({ ...base, location: 'Bengaluru', eligibilityResult: 'likely_eligible' }), { settings: confirmedSettings, now });
    const sPpo = scoreJobForShortlist(createJob({ ...base, location: 'Bengaluru', eligibilityResult: 'internship_ppo_verified' }), { settings: confirmedSettings, now });
    expect(sElig.totalScore).toBeGreaterThan(sLikely.totalScore);
    expect(sLikely.totalScore).toBeGreaterThan(sPpo.totalScore);

    const sBlr = scoreJobForShortlist(createJob({ ...base, location: 'Bengaluru', eligibilityResult: 'eligible' }), { settings: confirmedSettings, now });
    const sHyd = scoreJobForShortlist(createJob({ ...base, location: 'Hyderabad', eligibilityResult: 'eligible' }), { settings: confirmedSettings, now });
    const sPune = scoreJobForShortlist(createJob({ ...base, location: 'Pune', eligibilityResult: 'eligible' }), { settings: confirmedSettings, now });
    expect(sBlr.totalScore).toBeGreaterThan(sHyd.totalScore);
    expect(sHyd.totalScore).toBeGreaterThan(sPune.totalScore);

    // 48h freshness boundary: 20h (15pts) > 40h (13pts) > 60h (10pts)
    const f20h = scoreJobForShortlist(createJob({ ...base, location: 'Bengaluru', eligibilityResult: 'eligible', lastConfirmedActive: '2026-12-04T16:00:00Z' }), { settings: confirmedSettings, now });
    const f40h = scoreJobForShortlist(createJob({ ...base, location: 'Bengaluru', eligibilityResult: 'eligible', lastConfirmedActive: '2026-12-03T20:00:00Z' }), { settings: confirmedSettings, now });
    const f60h = scoreJobForShortlist(createJob({ ...base, location: 'Bengaluru', eligibilityResult: 'eligible', lastConfirmedActive: '2026-12-03T00:00:00Z' }), { settings: confirmedSettings, now });
    expect(f20h.breakdown.find((b) => b.dimension.startsWith('Freshness')).points).toBe(15);
    expect(f40h.breakdown.find((b) => b.dimension.startsWith('Freshness')).points).toBe(13);
    expect(f60h.breakdown.find((b) => b.dimension.startsWith('Freshness')).points).toBe(10);
  });

  it('gives zero positive bonus for missing salary, missing location, missing skills, or unverified profile skills', () => {
    const missingJob = {
      ...createJob({
        company: 'MysteryCo',
        title: 'Unknown Role',
        location: 'unknown',
        skills: [],
        salaryStatus: 'undisclosed',
        eligibilityResult: 'unclear',
        sourceType: 'manual_only',
        verificationLevel: 'unverified'
      }),
      lastConfirmedActive: null,
      last_confirmed_active_date: null,
      discoveredDate: null,
      discovered_date: null,
      firstSeen: ''
    };

    const scored = scoreJobForShortlist(missingJob, { settings: {}, now });
    expect(scored.breakdown.find((b) => b.dimension === 'Location Match').points).toBe(0);
    expect(scored.breakdown.find((b) => b.dimension === 'Verified Skill Overlap').points).toBe(0);
    expect(scored.breakdown.find((b) => b.dimension === 'Compensation Signal').points).toBe(0);
    expect(scored.breakdown.find((b) => b.dimension === 'Source Quality').points).toBe(0);
    expect(scored.totalScore).toBe(8); // only unclear eligibility base
  });

  it('excludes applied, senior, not_eligible, closed, and duplicate jobs, never pads <10, and breaks ties deterministically', () => {
    const jobs = [
      createJob({ canonical_job_id: 'job-b', company: 'BCo', title: 'Backend Engineer', location: 'Bengaluru', eligibilityResult: 'likely_eligible', lastConfirmedActive: '2026-12-05T11:00:00Z' }),
      createJob({ canonical_job_id: 'job-a', company: 'ACo', title: 'Backend Engineer', location: 'Bengaluru', eligibilityResult: 'likely_eligible', lastConfirmedActive: '2026-12-05T11:00:00Z' }),
      createJob({ canonical_job_id: 'job-applied', company: 'AppliedCo', title: 'Data Analyst', location: 'Bengaluru', eligibilityResult: 'eligible', applicationStatus: 'Applied' }),
      createJob({ canonical_job_id: 'job-senior', company: 'SeniorCo', title: 'Senior Backend Engineer', location: 'Bengaluru', eligibilityResult: 'senior' }),
      createJob({ canonical_job_id: 'job-closed', company: 'ClosedCo', title: 'Data Analyst', location: 'Bengaluru', eligibilityResult: 'eligible', activeStatus: 'Closed' }),
      createJob({ canonical_job_id: 'job-dup', company: 'DupCo', title: 'Data Analyst', location: 'Bengaluru', eligibilityResult: 'eligible', duplicateReviewStatus: 'merged_duplicate' })
    ];

    const applications = [
      createApplication({ id: 'app-1', jobId: 'job-applied', company: 'AppliedCo', role: 'Data Analyst', status: 'Applied' })
    ];

    const shortlist = buildTop10JobsToday(jobs, {
      settings: confirmedSettings,
      applications,
      now,
      inferRoleFamilyFn: inferRoleFamilyWithConfidence
    });

    expect(shortlist.items).toHaveLength(2);
    expect(shortlist.items[0].canonicalJobId).toBe('job-a'); // deterministic canonical ID tie-break
    expect(shortlist.items[1].canonicalJobId).toBe('job-b');
    expect(shortlist.exclusionCounts.applied).toBe(1);
    expect(shortlist.exclusionCounts.seniorOrIneligible).toBe(1);
    expect(shortlist.exclusionCounts.closedOrExpired).toBe(1);
    expect(shortlist.exclusionCounts.duplicateCollapsed).toBe(1);
    expect(shortlist.shortfallExplanation).toContain('Showing 2 qualifying job(s)');
  });
});

describe('Unit 06 — Role family inference & Gate 2 role-prep links', () => {
  it('infers supported PRD role families with visible confidence and unknown fallback', () => {
    expect(inferRoleFamilyWithConfidence({ title: 'Data Engineer' }).family).toBe('Data/AI');
    expect(inferRoleFamilyWithConfidence({ title: 'Data Engineer' }).confidence).toBe('high');
    expect(inferRoleFamilyWithConfidence({ title: 'Backend Developer' }).family).toBe('Backend');
    expect(inferRoleFamilyWithConfidence({ title: 'DevOps Engineer' }).family).toBe('DevOps/Cloud');
    expect(inferRoleFamilyWithConfidence({ title: 'Associate', jobDescription: 'Need React, HTML, CSS, TypeScript' }).family).toBe('Frontend');
    expect(inferRoleFamilyWithConfidence({ title: 'Associate', jobDescription: 'Need React, HTML, CSS, TypeScript' }).confidence).toBe('medium');
    expect(inferRoleFamilyWithConfidence({ title: 'Operations Trainee', jobDescription: 'Coordinate meetings' }).confidence).toBe('unknown');
  });

  it('builds role-specific prep checklists linking to Gate 2 topics and flagging missing resources honestly', () => {
    const prep = buildRolePrepChecklist(
      { title: 'Backend Engineer', skills: ['Python', 'SQL'] },
      [{ name: 'LeetCode SQL 50', url: null, verified: false }]
    );

    expect(prep.roleFamily).toBe('Backend');
    expect(prep.basisLabel).toContain('Based on job description');
    expect(prep.items.some((i) => i.routeId === 'dsa' && i.topicKey === 'Arrays & Hashing')).toBe(true);
    const sqlItem = prep.items.find((i) => i.id === 'sql-indexing');
    expect(sqlItem.missingResourceReason).toContain('No verified external link');
  });
});
