import { expect, test } from '@playwright/test';

test.describe('Unit 10 — Today Dashboard, Action Queue & Operating Targets', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('e2e_keep_unit10')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('e2e_keep_unit10', '1');
      }
    });
  });

  test('completes source actions from Today queue, edits weekly targets & daily 5.5h plan, and logs time persistently', async ({ page }) => {
    await page.goto('/');

    // Empty onboarding or default PRD §10.2 weekly targets (15/5/10/1) + 5.5h daily plan
    await expect(page.getByTestId('weekly-targets-progress')).toContainText('0 / 15');
    await expect(page.getByTestId('today-time-plan')).toContainText('5.5h planned');

    // Edit weekly targets
    await page.getByTestId('edit-weekly-targets-btn').click();
    await page.locator('input[name="applicationsPerWeek"]').fill('18');
    await page.getByRole('button', { name: 'Save Targets' }).click();
    await expect(page.getByTestId('weekly-targets-progress')).toContainText('0 / 18');

    // Log 30m explicitly
    await page.getByTestId('log-time-dsaAndCoding').click();
    await expect(page.getByTestId('today-time-plan')).toContainText('30m logged today');

    // Create a project milestone in Projects, return to Today, complete it from Today's Action Queue, verify source updated
    await page.getByTestId('nav-projects').click();
    await page.getByTestId('load-seed-projects-btn').click();
    const resumeCard = page.locator('[data-testid^="project-card-"]', { hasText: 'ResumeIQ' }).first();
    await resumeCard.locator('[data-testid^="project-checklist-btn-"]').click();
    const drawer = resumeCard.locator('[data-testid^="project-drawer-"]');
    await drawer.locator('input[name="mTitle"]').fill('Verify portfolio tests');
    await drawer.getByRole('button', { name: '+ Add Milestone' }).click();

    await page.getByTestId('nav-today').click();
    const msAction = page.locator('li[data-testid^="today-action-"]', { hasText: 'Verify portfolio tests' });
    await expect(msAction).toBeVisible();
    await msAction.locator('[data-testid^="complete-action-"]').click();

    // Weekly portfolio completion updates immediately AND persists across reload
    await expect(page.getByTestId('weekly-targets-progress')).toContainText('1 / 1');
    await page.reload();
    await expect(page.getByTestId('weekly-targets-progress')).toContainText('1 / 1');
    await expect(page.getByTestId('weekly-targets-progress')).toContainText('0 / 18');
    await expect(page.getByTestId('today-time-plan')).toContainText('30m logged today');
  });
});
