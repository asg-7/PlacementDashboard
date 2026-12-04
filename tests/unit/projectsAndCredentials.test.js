import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POST_MVP_IDEAS,
  PORTFOLIO_CHECKLIST_ITEMS,
  SEED_PROJECTS_SPEC,
  evaluatePortfolioReadiness,
  evaluatePostMvpGate,
  markCredentialVerificationInDraft,
  mergeSeedCredentialsInDraft,
  mergeSeedProjectsInDraft,
  toggleProjectChecklistItemInDraft,
  toggleProjectMilestoneInDraft,
  transitionProjectStatusInDraft,
  upsertProjectMilestoneInDraft
} from '../../src/domain/projectsAndCredentials.js';
import { createInitialState } from '../../src/utils/storage.js';

describe('Unit 09 — Projects, Portfolio Readiness Gate, Post-MVP Shortlist & Credentials', () => {
  it('loads PRD priority inventory honestly and preserves unknown/confidentiality flags', () => {
    const draft = createInitialState();
    const added = mergeSeedProjectsInDraft(draft);
    expect(added).toBe(SEED_PROJECTS_SPEC.length);

    const tsdpl = draft.projects.find((p) => p.name.includes('Machine Delay Breakdown'));
    expect(tsdpl.hasConfidentialDataWarning).toBe(true);
    expect(tsdpl.privacyReviewed).toBe(false);
    expect(tsdpl.status).toBe('Audit');
    expect(tsdpl.visibility).toBe('unknown');

    // Re-running seed merge never duplicates or overwrites user modifications
    tsdpl.notes = 'Custom audit note';
    expect(mergeSeedProjectsInDraft(draft)).toBe(0);
    expect(draft.projects.find((p) => p.id === tsdpl.id).notes).toBe('Custom audit note');
  });

  it('blocks Portfolio ready transition until all 12 checklist items and privacy review are complete', () => {
    const draft = createInitialState();
    mergeSeedProjectsInDraft(draft);
    const tsdpl = draft.projects.find((p) => p.name.includes('Machine Delay Breakdown'));

    // Try marking Portfolio ready immediately -> blocked
    const blocked1 = transitionProjectStatusInDraft(draft, tsdpl.id, 'Portfolio ready');
    expect(blocked1.ok).toBe(false);
    expect(blocked1.evalRes.missingKeys).toHaveLength(12);
    expect(tsdpl.status).toBe('Audit');

    // Check 11 items (missing securityPrivacyReview) -> still blocked + privacy warning
    for (const item of PORTFOLIO_CHECKLIST_ITEMS) {
      if (item.key !== 'securityPrivacyReview') {
        toggleProjectChecklistItemInDraft(draft, tsdpl.id, item.key);
      }
    }
    const blocked2 = transitionProjectStatusInDraft(draft, tsdpl.id, 'Portfolio ready');
    expect(blocked2.ok).toBe(false);
    expect(blocked2.evalRes.blockers.some((b) => b.includes('Confidential/TSDPL'))).toBe(true);

    // Check final 12th item (securityPrivacyReview) -> sets privacyReviewed & allows Portfolio ready
    toggleProjectChecklistItemInDraft(draft, tsdpl.id, 'securityPrivacyReview');
    expect(tsdpl.privacyReviewed).toBe(true);
    const allowed = transitionProjectStatusInDraft(draft, tsdpl.id, 'Portfolio ready');
    expect(allowed.ok).toBe(true);
    expect(tsdpl.status).toBe('Portfolio ready');

    // Unchecking an item later automatically steps down from Portfolio ready
    toggleProjectChecklistItemInDraft(draft, tsdpl.id, 'tests');
    expect(tsdpl.status).not.toBe('Portfolio ready');
  });

  it('tracks project milestones with evidence links and completion timestamps', () => {
    const draft = createInitialState();
    mergeSeedProjectsInDraft(draft);
    const resumeIq = draft.projects.find((p) => p.name === 'ResumeIQ');

    const m = upsertProjectMilestoneInDraft(draft, {
      projectId: resumeIq.id,
      title: 'Add parser failure tests',
      dueDate: '2026-12-12',
      evidenceUrl: 'https://github.com/asg-7/resumeiq/pull/1'
    });
    expect(draft.projectMilestones).toHaveLength(1);
    expect(m.status).toBe('pending');
    expect(m.evidenceUrl).toContain('github.com/asg-7/resumeiq');

    toggleProjectMilestoneInDraft(draft, m.id);
    expect(m.status).toBe('completed');
    expect(Boolean(m.completedAt)).toBe(true);

    toggleProjectMilestoneInDraft(draft, m.id);
    expect(m.status).toBe('pending');
    expect(m.completedAt).toBeNull();
  });

  it('keeps LabLedger and SheetGuard blocked until full discovery validation criteria pass', () => {
    const labLedger = DEFAULT_POST_MVP_IDEAS.find((i) => i.id === 'postmvp-labledger');
    const sheetGuard = DEFAULT_POST_MVP_IDEAS.find((i) => i.id === 'postmvp-sheetguard');

    expect(labLedger.status).toBe('blocked_mvp');
    expect(sheetGuard.status).toBe('blocked_mvp');
    expect(evaluatePostMvpGate(labLedger).canUnblock).toBe(false);
    expect(evaluatePostMvpGate({ ...labLedger, interviewCount: 4, competitorsDocumented: true, pilotTesterCount: 1, hasProblemBrief: true }).canUnblock).toBe(false);
    expect(evaluatePostMvpGate({ ...labLedger, interviewCount: 5, competitorsDocumented: true, pilotTesterCount: 1, hasProblemBrief: true }).canUnblock).toBe(true);
  });

  it('loads PRD candidate credentials without assuming free access and records explicit verification', () => {
    const draft = createInitialState();
    const count = mergeSeedCredentialsInDraft(draft);
    expect(count).toBeGreaterThanOrEqual(5);

    for (const c of draft.credentials) {
      expect(c.verificationStatus).toBe('unverified');
      expect(c.costModel).not.toBe('free');
    }

    const ms = draft.credentials.find((c) => c.provider === 'Microsoft');
    markCredentialVerificationInDraft(draft, ms.id, {
      verificationStatus: 'verified',
      verifiedDate: '2026-12-05',
      notes: 'Confirmed free lab assessment available for selected module.'
    });
    expect(ms.verificationStatus).toBe('verified');
    expect(ms.verifiedDate).toBe('2026-12-05');
    expect(evaluatePortfolioReadiness({ checklist: {} }).totalCount).toBe(12);
  });
});
