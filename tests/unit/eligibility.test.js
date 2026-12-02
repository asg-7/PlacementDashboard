import { describe, expect, it } from 'vitest';
import { evaluateGate1Eligibility, inferRoleLane } from '../../src/utils/eligibility';

describe('Gate 1 minimal eligibility engine (§6.1)', () => {
  it('matches "2027 batch" as likely_eligible with exact matched text', () => {
    const res = evaluateGate1Eligibility('Hiring Software Engineer for the 2027 batch.');
    expect(res.result).toBe('likely_eligible');
    expect(res.ruleApplied).toBe('batch_2027');
    expect(res.matchedText).toBe('2027 batch');
    expect(res.provisional).toBe(true);
  });

  it('matches "2027 graduates" as likely_eligible', () => {
    const res = evaluateGate1Eligibility('Open exclusively to 2027 graduates in CS/IT/ECS.');
    expect(res.result).toBe('likely_eligible');
    expect(res.ruleApplied).toBe('graduates_2027');
    expect(res.matchedText).toBe('2027 graduates');
  });

  it('matches "Final-year students" as likely_eligible', () => {
    const res = evaluateGate1Eligibility('Final-year students with strong Python skills may apply.');
    expect(res.result).toBe('likely_eligible');
    expect(res.ruleApplied).toBe('final_year_students');
    expect(res.matchedText).toBe('Final-year students');
  });

  it('matches "Freshers" as likely_eligible', () => {
    const res = evaluateGate1Eligibility('Great opportunity for Freshers looking for data roles.');
    expect(res.result).toBe('likely_eligible');
    expect(res.ruleApplied).toBe('freshers');
    expect(res.matchedText).toBe('Freshers');
  });

  it('matches "Graduated 2024–2026" as likely_ineligible', () => {
    const res = evaluateGate1Eligibility('Candidates who Graduated 2024–2026 are eligible.');
    expect(res.result).toBe('likely_ineligible');
    expect(res.ruleApplied).toBe('graduated_2024_2026');
    expect(res.matchedText).toBe('Graduated 2024–2026');
  });

  it('matches "3+ years required" as likely_ineligible', () => {
    const res = evaluateGate1Eligibility('Minimum 3+ years required in production backend systems.');
    expect(res.result).toBe('likely_ineligible');
    expect(res.ruleApplied).toBe('three_plus_years');
    expect(res.matchedText).toBe('3+ years required');
  });

  it('prioritizes explicit exclusion over inclusion when both appear', () => {
    const res = evaluateGate1Eligibility(
      'Freshers are encouraged to check our portal, however 3+ years required for this role.'
    );
    expect(res.result).toBe('likely_ineligible');
    expect(res.conflictingMatches.length).toBeGreaterThan(0);
  });

  it('returns unclear when none of the six Gate 1 rules match', () => {
    const res = evaluateGate1Eligibility('Looking for a Data Analyst with SQL and Python skills.');
    expect(res.result).toBe('unclear');
    expect(res.matchedText).toBe('');
    expect(res.ruleApplied).toBeNull();
  });

  it('infers role lanes accurately for primary and secondary tracks', () => {
    expect(inferRoleLane('Junior Data Analyst', 'SQL and Power BI')).toBe('Data Analytics');
    expect(inferRoleLane('Data Engineer', 'Spark and Airflow')).toBe('Data Engineering');
    expect(inferRoleLane('Applied ML Engineer', 'PyTorch and NLP')).toBe('Applied Machine Learning');
    expect(inferRoleLane('Backend Developer', 'FastAPI')).toBe('Backend Development');
  });
});
