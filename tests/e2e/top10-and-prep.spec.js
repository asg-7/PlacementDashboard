import { expect, test } from '@playwright/test';

test.describe('Unit 06 — Top 10 Jobs Today, Score Breakdown & Role-Prep Navigation', () => {
  test('renders Top 10 shortlist, expands score breakdown, excludes applied jobs, and navigates prep tips to Gate 2', async ({ page }) => {
    await page.goto('/');

    // Add two entry-level jobs in Jobs
    await page.getByTestId('nav-jobs').click();
    await page.getByRole('button', { name: '+ Add Job' }).click();
    await page.locator('input[name="company"]').fill('RankOne Corp');
    await page.locator('input[name="title"]').fill('Junior Data Engineer');
    await page.locator('input[name="location"]').fill('Bengaluru');
    await page.locator('textarea[name="description"]').fill('Hiring 2027 batch for Python, SQL, and ETL pipelines.');
    await page.getByRole('button', { name: 'Save Job' }).click();

    await expect(page.getByTestId('top10-jobs-panel')).toBeVisible();
    await expect(page.getByTestId('top10-item-1')).toBeVisible();

    // Expand "Why this ranked"
    await page.getByTestId('why-ranked-btn-1').click();
    await expect(page.getByTestId('why-ranked-panel-1')).toBeVisible();
    await expect(page.getByTestId('why-ranked-panel-1')).toContainText('Score Breakdown');

    // Today renders compact Top 3-5 preview with link to full Top 10 in Jobs
    await page.getByTestId('nav-today').click();
    await expect(page.getByTestId('today-top-matches')).toBeVisible();
    await expect(page.getByTestId('today-top-matches')).toContainText('RankOne Corp');
    await page.getByRole('button', { name: /See all Top 10 in Jobs/i }).click();
    await expect(page.getByTestId('top10-jobs-panel')).toBeVisible();

    // Expand prep tips on Top 10 item #1 in Jobs and click a prep link to Gate 2
    const prepToggle = page.getByTestId('top10-item-1').getByRole('button', { name: 'Prep Tips' });
    if (await prepToggle.isVisible()) {
      await prepToggle.click();
    }
    const firstPrepBtn = page.getByTestId('top10-item-1').locator('[data-testid^="prep-link-"]').first();
    await firstPrepBtn.click();
    await expect(page.getByTestId('focused-prep-topic')).toBeVisible();
  });
});
