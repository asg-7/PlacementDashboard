import { describe, expect, it } from 'vitest';
import fixtures from '../fixtures/eligibility-cases.json';
import { evaluateGate2Eligibility } from '../../src/utils/eligibility';

describe('Gate 2 full eligibility engine & 25 synthetic fixtures (§6.2–§6.5)', () => {
  it('contains at least 25 synthetic test fixtures', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(25);
  });

  fixtures.forEach((fx) => {
    it(`${fx.id}: ${fx.name}`, () => {
      const res = evaluateGate2Eligibility(fx.jd, fx.settings);
      expect(res.result).toBe(fx.expectedResult);
      if (fx.expectedMatch) {
        expect(res.matchedText.toLowerCase()).toContain(fx.expectedMatch.toLowerCase());
      } else {
        expect(res.matchedText).toBe('');
      }
      if (fx.expectedJoining) {
        expect(res.joiningAfterGraduation).toBe(fx.expectedJoining);
      }
      expect(res.provisional).toBe(false);
    });
  });

  it('keeps explicit exclusion above generic inclusion when negated', () => {
    const res = evaluateGate2Eligibility(
      'Graduates welcome! Note: Not open to 2027 graduates.',
      { graduationYear: 2027, currentCgpa: '7.5', hasActiveBacklogs: 'false' }
    );
    expect(res.result).toBe('not_eligible');
    expect(res.matchedText).toMatch(/Not open to 2027/i);
  });

  it('flags missing user info cleanly when Settings preconditions are unconfirmed', () => {
    const res = evaluateGate2Eligibility('2027 batch role.', {});
    expect(res.result).toBe('likely_eligible');
    expect(res.missingUserInfo).toEqual(
      expect.arrayContaining(['Confirmed CGPA', 'Confirmed backlog status', 'Confirmed graduation date'])
    );
  });
});
