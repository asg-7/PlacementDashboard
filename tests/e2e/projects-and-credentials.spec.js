import { expect, test } from '@playwright/test';

test.describe('Unit 09 — Projects, Portfolio Readiness Checklist, Post-MVP Gate & Credentials', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('e2e_keep_unit09')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('e2e_keep_unit09', '1');
      }
    });
  });

  test('loads inventory, blocks Portfolio ready until 12/12 + privacy review, isolates LabLedger/SheetGuard, and tracks credentials', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-projects').click();
    await expect(page.getByTestId('view-projects-shell')).toBeVisible();

    await page.getByTestId('load-seed-projects-btn').click();
    const resumeCard = page.locator('[data-testid^="project-card-"]', { hasText: 'ResumeIQ' }).first();
    await expect(resumeCard).toBeVisible();

    // Try marking Portfolio ready before checking 12 items -> remains Audit
    await resumeCard.getByLabel('Status for ResumeIQ').selectOption('Portfolio ready');
    await expect(resumeCard.getByLabel('Status for ResumeIQ')).toHaveValue('Audit');

    // Expand Checklist & Milestones, check all 12 items, add milestone
    await resumeCard.locator('[data-testid^="project-checklist-btn-"]').click();
    const drawer = resumeCard.locator('[data-testid^="project-drawer-"]');
    await expect(drawer).toBeVisible();

    const checkboxes = drawer.locator('input[type="checkbox"]');
    const count = await checkboxes.count();
    for (let i = 0; i < count; i += 1) {
      await checkboxes.nth(i).check();
    }

    await resumeCard.getByLabel('Status for ResumeIQ').selectOption('Portfolio ready');
    await expect(resumeCard.getByLabel('Status for ResumeIQ')).toHaveValue('Portfolio ready');

    // Add a milestone
    await drawer.locator('input[name="mTitle"]').fill('Document parser accuracy disclaimer');
    await drawer.getByRole('button', { name: '+ Add Milestone' }).click();
    await expect(drawer.getByText('Document parser accuracy disclaimer')).toBeVisible();

    // Check Post-MVP Shortlist blocking
    await page.getByTestId('projects-tab-postmvp').click();
    await expect(page.getByTestId('postmvp-card-postmvp-labledger')).toContainText('blocked_mvp');
    await expect(page.getByTestId('postmvp-card-postmvp-sheetguard')).toContainText('blocked_mvp');
    await page
      .getByTestId('postmvp-card-postmvp-labledger')
      .getByLabel(/Gate status/)
      .selectOption('ready_for_prototype');
    await expect(page.getByTestId('postmvp-card-postmvp-labledger')).toContainText('blocked_mvp');

    // Check Credentials tab
    await page.getByTestId('projects-tab-credentials').click();
    await page.getByTestId('load-seed-credentials-btn').click();
    const msCard = page.getByTestId('credential-card-cred-ms-applied-skills');
    await expect(msCard).toContainText('unverified');
    await msCard.getByRole('button', { name: /Mark Checked & Verified/ }).click();
    await expect(msCard).toContainText('verified');

    // Reload and confirm persistence
    await page.reload();
    await expect(page.getByTestId('projects-ready-count')).toHaveText('1');
  });
});
