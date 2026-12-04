import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import Top10JobsPanel from '../../src/components/shared/Top10JobsPanel';
import {
  confirmExternalSubmission,
  createReapplicationInDraft,
  findActiveApplicationForJob,
  transitionApplicationStatusInDraft,
  upsertAssessmentInDraft,
  upsertInterviewInDraft,
  upsertOfferInDraft
} from '../../src/domain/applicationPipeline';
import { createJob } from '../../src/domain/canonicalModel';
import { mergeFeedSnapshotIntoState } from '../../src/domain/jobRefresh';
import { buildTop10JobsToday } from '../../src/domain/jobScoring';
import { PPO_EVIDENCE_OPTIONS, isSubmittedApplication } from '../../src/utils/quality';
import { createInitialState } from '../../src/utils/storage';

function Top10Harness({ initialJob }) {
  const [state, setState] = useState(() => {
    const s = createInitialState();
    s.jobs = [initialJob];
    return s;
  });
  const mutateState = (fn) =>
    setState((prev) => {
      const clone = JSON.parse(JSON.stringify(prev));
      fn(clone);
      return clone;
    });
  return (
    <div>
      <Top10JobsPanel state={state} mutateState={mutateState} addToast={vi.fn()} onNavigate={vi.fn()} />
      <div data-testid="app-count">{state.applications.length}</div>
      <div data-testid="job-status">{state.jobs[0]?.applicationStatus}</div>
    </div>
  );
}

describe('Unit 07 Application pipeline, confirmation integrity & history', () => {
  it('distinguishes pre-submit vs submitted vs terminal outcomes without inflating submitted counts', () => {
    expect(isSubmittedApplication({ status: 'To review' })).toBe(false);
    expect(isSubmittedApplication({ status: 'Saved' })).toBe(false);
    expect(isSubmittedApplication({ status: 'Ready to apply' })).toBe(false);

    expect(isSubmittedApplication({ status: 'Applied', dateApplied: '2026-12-04' })).toBe(true);
    expect(isSubmittedApplication({ status: 'Assessment' })).toBe(true);
    expect(isSubmittedApplication({ status: 'Technical interview' })).toBe(true);
    expect(isSubmittedApplication({ status: 'HR / final round' })).toBe(true);
    expect(isSubmittedApplication({ status: 'Accepted' })).toBe(true);

    expect(isSubmittedApplication({ status: 'Rejected', dateApplied: '' })).toBe(false);
    expect(isSubmittedApplication({ status: 'Rejected', dateApplied: '2026-12-01' })).toBe(true);
    expect(isSubmittedApplication({ status: 'No response', dateApplied: '2026-11-20' })).toBe(true);
  });

  it('prevents active duplicates and supports explicit linked reapplication preserving prior attempt', () => {
    const draft = createInitialState();
    const job = createJob({
      id: 'job_abc',
      canonical_job_id: 'job_abc',
      company: 'Razorpay',
      title: 'Associate Data Analyst',
      officialApplicationUrl: 'https://jobs.razorpay.example/1',
      location: 'Bengaluru',
      eligibilityResult: 'eligible',
      activeStatus: 'Active'
    });
    draft.jobs.push(job);

    const { nextState, application } = confirmExternalSubmission(draft, {
      job,
      resumeVersion: 'Resume_v1.pdf',
      nowIso: '2026-12-04T10:00:00.000Z'
    });

    expect(application.status).toBe('Applied');
    expect(application.confirmationStatus).toBe('user_confirmed');
    expect(nextState.jobs[0].applicationStatus).toBe('Applied');

    // One active application per requisition
    const activeMatch = findActiveApplicationForJob(nextState.applications, {
      jobId: 'job_abc',
      company: 'Razorpay',
      title: 'Associate Data Analyst'
    });
    expect(activeMatch?.id).toBe(application.id);

    // Terminal outcome preserves history and unlocks explicit reapplication
    transitionApplicationStatusInDraft(nextState, application.id, 'Rejected', {
      note: 'Did not clear OA cutoff',
      nowIso: '2026-12-10T10:00:00.000Z'
    });
    expect(nextState.applications).toHaveLength(1);
    expect(nextState.applications[0].outcome).toBe('Rejected');
    expect(nextState.applications[0].statusHistory.length).toBeGreaterThanOrEqual(2);

    const reapp = createReapplicationInDraft(nextState, application.id, {
      resumeVersion: 'Resume_v2.pdf',
      nowIso: '2027-01-15T10:00:00.000Z'
    });
    expect(nextState.applications).toHaveLength(2);
    expect(reapp.reapplicationOf).toBe(application.id);
    expect(reapp.attemptNumber).toBe(2);
    expect(reapp.status).toBe('Ready to apply');
    expect(nextState.applications[0].status).toBe('Rejected'); // prior untouched
  });

  it('excludes confirmed Applied jobs from Top 10 and preserves user state across feed refreshes', () => {
    const job = createJob({
      id: 'job_top10_1',
      canonical_job_id: 'job_top10_1',
      company: 'Swiggy',
      title: 'Junior Data Engineer',
      officialApplicationUrl: 'https://boards.greenhouse.io/swiggy/jobs/1',
      location: 'Bengaluru',
      eligibilityResult: 'eligible',
      roleFitResult: 'Data Engineering',
      roleFamily: 'Data Engineering',
      activeStatus: 'Active',
      discoveredDate: '2026-12-04T09:00:00.000Z'
    });

    const baseState = createInitialState();
    baseState.jobs = [job];

    const before = buildTop10JobsToday(baseState.jobs, {
      applications: baseState.applications,
      nowIso: '2026-12-04T12:00:00.000Z'
    });
    expect(before.items).toHaveLength(1);

    const { nextState } = confirmExternalSubmission(baseState, {
      job,
      resumeVersion: 'Resume_DE_v3.pdf',
      nowIso: '2026-12-04T12:05:00.000Z'
    });

    const after = buildTop10JobsToday(nextState.jobs, {
      applications: nextState.applications,
      nowIso: '2026-12-04T12:10:00.000Z'
    });
    expect(after.items).toHaveLength(0);

    // Feed refresh must never overwrite applicationStatus or application/assessment/offer history
    upsertAssessmentInDraft(nextState, {
      applicationId: nextState.applications[0].id,
      platform: 'HackerRank',
      dueDate: '2026-12-09',
      topics: ['SQL', 'Python']
    });
    upsertInterviewInDraft(nextState, {
      applicationId: nextState.applications[0].id,
      round: 'Technical Round 1',
      scheduledAt: '2026-12-14',
      selfAssessment: 'Strong SQL window functions',
      outcome: 'Advanced'
    });
    upsertOfferInDraft(nextState, {
      applicationId: nextState.applications[0].id,
      fixedPay: '10 LPA',
      variablePay: '1 LPA',
      joiningBonus: '50000',
      equity: '2L ESOP',
      ctc: '13 LPA',
      bondAgreement: 'None',
      probation: '6 months',
      location: 'Bengaluru',
      workMode: 'hybrid'
    });

    const { nextState: refreshed } = mergeFeedSnapshotIntoState(nextState, {
      lastSuccessfulRefresh: '2026-12-05T02:00:00.000Z',
      jobs: [
        {
          id: 'job_top10_1',
          canonical_job_id: 'job_top10_1',
          company: 'Swiggy',
          title: 'Junior Data Engineer',
          officialApplicationUrl: 'https://boards.greenhouse.io/swiggy/jobs/1',
          location: 'Bengaluru',
          eligibilityResult: 'eligible',
          activeStatus: 'Active'
        }
      ]
    });

    expect(refreshed.jobs[0].applicationStatus).toBe('Applied');
    expect(refreshed.applications).toHaveLength(1);
    expect(refreshed.assessments).toHaveLength(1);
    expect(refreshed.interviews).toHaveLength(1);
    expect(refreshed.offers).toHaveLength(1);
    expect(refreshed.offers[0].fixedPay).toBe('10 LPA');
    expect(refreshed.offers[0].bondAgreement).toBe('None');
    expect(PPO_EVIDENCE_OPTIONS).toEqual([
      'Documented',
      'Credible but incomplete',
      'Unverified',
      'No PPO pathway'
    ]);
  });

  it('never marks Applied on link click unless user explicitly confirms in dialog', () => {
    const job = createJob({
      id: 'job_ui_confirm',
      canonical_job_id: 'job_ui_confirm',
      company: 'Zerodha',
      title: 'Backend Developer',
      officialApplicationUrl: 'https://careers.zerodha.example/jobs/99',
      location: 'Bengaluru',
      eligibilityResult: 'eligible',
      roleFitResult: 'Backend',
      roleFamily: 'Backend',
      activeStatus: 'Active',
      discoveredDate: '2026-12-04T08:00:00.000Z'
    });

    render(<Top10Harness initialJob={job} />);

    fireEvent.click(screen.getByTestId('top10-apply-link-1'));
    expect(screen.getByTestId('apply-confirmation-dialog')).toBeInTheDocument();
    expect(screen.getByText(/Did you submit this application\?/i)).toBeInTheDocument();

    // Decline -> no state mutation!
    fireEvent.click(screen.getByTestId('confirm-applied-no'));
    expect(screen.queryByTestId('apply-confirmation-dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('job-status')).toHaveTextContent('Discovered');
    expect(screen.getByTestId('app-count')).toHaveTextContent('0');

    // Open again and confirm -> updates atomically and removes from Top 10
    fireEvent.click(screen.getByTestId('top10-apply-link-1'));
    fireEvent.change(screen.getByTestId('apply-confirm-resume'), {
      target: { value: 'Resume_Backend_v2.pdf' }
    });
    fireEvent.click(screen.getByTestId('confirm-applied-yes'));

    expect(screen.getByTestId('job-status')).toHaveTextContent('Applied');
    expect(screen.getByTestId('app-count')).toHaveTextContent('1');
    expect(screen.getByTestId('top10-empty-state')).toBeInTheDocument();
  });
});
