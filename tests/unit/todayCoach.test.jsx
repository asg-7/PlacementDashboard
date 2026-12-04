import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import TodayView from '../../src/views/mvp/TodayView';
import {
  DEFAULT_DAILY_TIME_ALLOCATION,
  DEFAULT_WEEKLY_TARGETS,
  buildCrossGateActionQueue,
  completeActionItemInDraft,
  computeTodayDashboardMetrics,
  logDailyTimeSessionInDraft
} from '../../src/domain/todayCoach';
import {
  createApplication,
  createAssessment,
  createDSAProblem,
  createInterview,
  createLearningItem,
  createProject,
  createProjectMilestone
} from '../../src/domain/canonicalModel';
import {
  createInitialState,
  formatLocalIsoDate,
  getStartOfCurrentWeekIso,
  shouldShowExportReminder
} from '../../src/utils/storage';

function TodayHarness({ initialState }) {
  const [state, setState] = useState(initialState);
  const mutateState = (fn) =>
    setState((prev) => {
      const clone = JSON.parse(JSON.stringify(prev));
      fn(clone);
      return clone;
    });
  return (
    <TodayView
      state={state}
      mutateState={mutateState}
      addToast={vi.fn()}
      onNavigate={vi.fn()}
      showWelcomeBack={false}
      onDismissWelcomeBack={vi.fn()}
      onExportJson={vi.fn()}
    />
  );
}

describe('Unit 10 — Today dashboard, action queue, timezone boundaries & operating targets', () => {
  it('reconciles counts strictly against persisted fixtures and renders empty onboarding on zero data', () => {
    const emptyState = createInitialState('2026-12-09T09:00:00.000Z');
    const emptyMetrics = computeTodayDashboardMetrics(emptyState, { now: new Date('2026-12-09T09:00:00.000Z') });
    expect(emptyMetrics.hasAnyData).toBe(false);
    expect(emptyMetrics.submittedThisWeek).toHaveLength(0);
    expect(emptyMetrics.weeklyTargets).toEqual(DEFAULT_WEEKLY_TARGETS);
    expect(emptyMetrics.dailyAllocation.totalHours).toBe(5.5);
    expect(emptyMetrics.dailyAllocation.allocation).toEqual(DEFAULT_DAILY_TIME_ALLOCATION);

    render(<TodayHarness initialState={emptyState} />);
    expect(screen.getByTestId('today-empty-onboarding')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-submitted-week')).toHaveTextContent('0');
  });

  it('handles local timezone boundaries without shifting Monday/Sunday week starts backward', () => {
    // Dec 7, 2026 is a Monday; even at 00:15 local time, week start MUST be 2026-12-07
    const mondayEarly = new Date(2026, 11, 7, 0, 15, 0);
    expect(formatLocalIsoDate(mondayEarly)).toBe('2026-12-07');
    expect(getStartOfCurrentWeekIso(mondayEarly)).toBe('2026-12-07');

    // Dec 13, 2026 is Sunday night 23:55 local -> still belongs to week starting 2026-12-07
    const sundayLate = new Date(2026, 11, 13, 23, 55, 0);
    expect(getStartOfCurrentWeekIso(sundayLate)).toBe('2026-12-07');
  });

  it('reconciles follow-ups, assessments, interviews, DSA revisions, and project milestones with completion propagation', () => {
    const now = new Date('2026-12-09T10:00:00.000Z');
    const draft = createInitialState('2026-12-09T08:00:00.000Z');

    // Saved app must NOT count toward submittedThisWeek; Applied app MUST count
    const savedApp = createApplication({ id: 'app-saved', company: 'Alpha', role: 'DE', status: 'Saved', dateSaved: '2026-12-09' });
    const appliedApp = createApplication({
      id: 'app-applied',
      company: 'Beta',
      role: 'Analyst',
      status: 'Applied',
      dateApplied: '2026-12-08',
      followUpDate: '2026-12-09'
    });
    draft.applications.push(savedApp, appliedApp);

    const asmt = createAssessment({
      id: 'asmt-1',
      applicationId: 'app-applied',
      company: 'Beta',
      role: 'Analyst',
      dueDate: '2026-12-09',
      platform: 'HackerRank',
      status: 'Scheduled'
    });
    draft.assessments.push(asmt);

    const intv = createInterview({
      id: 'intv-1',
      applicationId: 'app-applied',
      company: 'Beta',
      role: 'Analyst',
      round: 'Technical Round 1',
      scheduledAt: '2026-12-11',
      outcome: 'Pending'
    });
    draft.interviews.push(intv);

    const dsaProb = createDSAProblem({
      id: 'dsa-1',
      canonicalProblemId: 'dsa-1',
      title: 'Two Sum',
      primaryPattern: 'Arrays & Hashing',
      nextRevisionDate: '2026-12-08', // overdue
      attemptCount: 1,
      independentSolved: true,
      masteryState: 'solved_independent'
    });
    draft.dsaProblems.push(dsaProb);

    const proj = createProject({ id: 'proj-1', name: 'ResumeIQ' });
    const ms = createProjectMilestone({ id: 'ms-1', projectId: 'proj-1', title: 'Add tests', status: 'pending' });
    draft.projects.push(proj);
    draft.projectMilestones.push(ms);

    const learn = createLearningItem({
      id: 'learn-1',
      category: 'SQL',
      topic: 'Window Functions',
      status: 'In progress',
      nextAction: 'Solve 5 rank queries'
    });
    draft.learningItems.push(learn);

    const metrics = computeTodayDashboardMetrics(draft, { now });
    expect(metrics.submittedThisWeek).toHaveLength(1);
    expect(metrics.awaitingFollowUp).toHaveLength(1);
    expect(metrics.dueAssessments).toHaveLength(1);
    expect(metrics.upcomingInterviews).toHaveLength(1);
    expect(metrics.revisionQueue.overdue).toHaveLength(1);
    expect(metrics.openMilestones).toHaveLength(1);
    expect(metrics.learningNextItems).toHaveLength(1);

    const queue = buildCrossGateActionQueue(draft, { todayIso: '2026-12-09' });
    expect(queue.length).toBeGreaterThanOrEqual(6);

    // Completing assessment updates underlying draft.assessments
    const oaAct = queue.find((q) => q.sourceModule === 'assessments');
    expect(completeActionItemInDraft(draft, oaAct, { now })).toBe(true);
    expect(draft.assessments[0].status).toBe('Submitted');

    // Completing DSA revision updates dsaProblems & appends dsaAttempts
    const revAct = queue.find((q) => q.sourceModule === 'dsaProblems');
    expect(completeActionItemInDraft(draft, revAct, { now })).toBe(true);
    expect(draft.dsaAttempts).toHaveLength(1);
    expect(draft.dsaProblems[0].nextRevisionDate > '2026-12-09').toBe(true);

    // Completing project milestone marks milestone completed & counts toward weekly portfolio progress
    const msAct = queue.find((q) => q.sourceModule === 'projectMilestones');
    expect(completeActionItemInDraft(draft, msAct, { now })).toBe(true);
    expect(draft.projectMilestones[0].status).toBe('completed');

    // Completing learning action updates draft.learningItems status
    const learnAct = queue.find((q) => q.sourceModule === 'learningItems');
    expect(completeActionItemInDraft(draft, learnAct, { now })).toBe(true);
    expect(draft.learningItems[0].status).toBe('Completed');

    // Follow-up logged shifts followUpDate +7d
    const appAct = queue.find((q) => q.sourceModule === 'applications');
    expect(completeActionItemInDraft(draft, appAct, { now })).toBe(true);
    expect(draft.applications.find((a) => a.id === 'app-applied').followUpDate).toBe('2026-12-16');

    // Explicit time logging does not infer from idle open and records minutes accurately
    logDailyTimeSessionInDraft(draft, { blockKey: 'dsaAndCoding', minutes: 45, now });
    const postMetrics = computeTodayDashboardMetrics(draft, { now });
    expect(postMetrics.totalLoggedMinutesToday).toBe(45);
    expect(postMetrics.loggedMinutesByBlock.dsaAndCoding).toBe(45);
    expect(postMetrics.completedMilestonesThisWeek).toHaveLength(1);
  });

  it('edits weekly targets & daily time allocation via TodayView and checks >48h / 10+ mutations backup trigger', () => {
    const now = new Date('2026-12-10T10:00:00Z');
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-08T09:59:00Z', mutationsSinceLastExport: 0 }, now)).toBe(true);
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-10T01:00:00Z', mutationsSinceLastExport: 10 }, now)).toBe(true);
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-10T01:00:00Z', mutationsSinceLastExport: 9 }, now)).toBe(false);

    const state = createInitialState();
    state.meta.lastExportAt = null;
    render(<TodayHarness initialState={state} />);

    expect(screen.getByTestId('export-reminder-banner')).toBeInTheDocument();
    expect(screen.getByTestId('weekly-targets-progress')).toHaveTextContent('0 / 15');

    fireEvent.click(screen.getByTestId('edit-weekly-targets-btn'));
    const form = screen.getByTestId('weekly-targets-form');
    fireEvent.change(form.querySelector('input[name="applicationsPerWeek"]'), { target: { value: '20' } });
    fireEvent.change(form.querySelector('input[name="portfolioMilestonesPerWeek"]'), { target: { value: '2' } });
    fireEvent.submit(form);

    expect(screen.getByTestId('weekly-targets-progress')).toHaveTextContent('0 / 20');
    expect(screen.getByTestId('weekly-targets-progress')).toHaveTextContent('0 / 2');

    // Explicit time logging button updates logged minutes
    fireEvent.click(screen.getByTestId('log-time-jobDiscoveryAndApps'));
    expect(screen.getByTestId('today-time-plan')).toHaveTextContent('30m logged today');
  });
});
