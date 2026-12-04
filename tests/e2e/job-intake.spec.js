import { expect, test } from '@playwright/test';

test.describe('Unit 03 — Three Job Intake Paths, Classifier & Senior Exclusion', () => {
  test('1. Blocked URL produces usable fallback preserving URL, and Paste JD auto-parses + allows manual edits', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-jobs').click();
    await page.getByRole('button', { name: '+ Add Job' }).click();

    // Path 1: Paste gated URL -> safe fallback preserving URL
    await page.getByTestId('intake-tab-url').click();
    await page.locator('input[name="url"]').fill('https://www.linkedin.com/jobs/view/123456');
    await page.getByTestId('fetch-job-url-btn').click();
    await expect(page.getByTestId('url-fallback-banner')).toBeVisible();
    await expect(page.locator('input[name="url"]')).toHaveValue('https://www.linkedin.com/jobs/view/123456');

    // Path 2: Paste raw JD & auto-parse fields
    await page.locator('textarea[name="description"]').fill(
      'Company: Acme Analytics\nRole: Junior Data Analyst\nLocation: Hyderabad\nWe are hiring 2027 batch freshers with Python and SQL. CTC: ₹9 LPA.'
    );
    await page.getByTestId('parse-jd-btn').click();
    await expect(page.locator('input[name="company"]')).toHaveValue('Acme Analytics');
    await expect(page.locator('input[name="title"]')).toHaveValue('Junior Data Analyst');
    await expect(page.locator('input[name="location"]')).toHaveValue('Hyderabad');

    // Manual edit after parsing
    await page.locator('input[name="title"]').fill('Associate Data Analyst');
    await page.getByRole('button', { name: 'Save Job' }).click();

    const card = page.locator('.mvp-job-card', { hasText: 'Acme Analytics' });
    await expect(card).toBeVisible();
    await expect(card.getByText('Associate Data Analyst')).toBeVisible();

    // Raw text preserved via View JD
    await card.getByRole('button', { name: 'View JD' }).click();
    await expect(card.locator('.mvp-jd-preview')).toContainText('We are hiring 2027 batch freshers');
  });

  test('2. Senior role is excluded from recommended entry-level feed and kept in audit drawer', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-jobs').click();
    await page.getByRole('button', { name: '+ Add Job' }).click();

    await page.locator('input[name="company"]').fill('SeniorTest Corp');
    await page.locator('input[name="title"]').fill('Senior Staff Backend Engineer');
    await page.locator('textarea[name="description"]').fill('Requires 5+ years of distributed systems experience.');
    await expect(page.getByTestId('live-eligibility-preview')).toContainText('senior');
    await page.getByRole('button', { name: 'Save Job' }).click();

    // Not in primary entry-level cards until audit drawer is expanded
    await expect(page.locator('.mvp-job-card', { hasText: 'SeniorTest Corp' })).toHaveCount(0);
    await page.getByRole('button', { name: /Show Senior \/ Not Eligible Jobs/i }).click();
    await expect(page.locator('.mvp-job-card', { hasText: 'SeniorTest Corp' })).toBeVisible();
  });
});
