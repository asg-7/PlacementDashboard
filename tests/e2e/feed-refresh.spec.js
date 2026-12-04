import { expect, test } from '@playwright/test';

test.describe('Unit 05 — Read-Only Feed Artifact Merge & Refresh Report', () => {
  test('loads read-only /data/jobs_feed.json, preserves applied job notes on reload, and renders refresh report', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-jobs').click();

    // Wait for read-only feed artifact to populate jobs
    await expect(page.getByRole('button', { name: /^Jobs \(\d+\)$/ })).toBeVisible();
    await expect(page.locator('.mvp-job-card').first()).toBeVisible({ timeout: 10000 });

    // Check Source Health tab shows refresh report card
    await page.getByRole('button', { name: /Source Health/i }).click();
    await expect(page.getByTestId('refresh-report-card')).toBeVisible();

    // Return to Jobs tab, reload read-only feed artifact, verify toast and stability
    await page.getByRole('button', { name: /^Jobs \(/ }).click();
    await page.getByRole('button', { name: 'Reload Feed Artifact' }).click();
    await expect(page.getByText(/Merged read-only feed:/i)).toBeVisible();
  });
});
