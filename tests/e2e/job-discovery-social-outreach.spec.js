import { expect, test } from '@playwright/test';

test.describe('Job Discovery Upgrade, Social Hiring, Filters & Job-Linked Outreach', () => {
  test('Social Hiring tab, DailyFreshJobs unverified lead capture, filters, and job->outreach->job roundtrip', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-jobs').click();

    // 1. Social Hiring tab shows X saved searches, Reddit communities, DailyFreshJobs & preserved LinkedIn shortcuts
    await page.getByTestId('tab-social-hiring').click();
    await expect(page.getByTestId('social-hiring-panel')).toBeVisible();
    await expect(page.getByTestId('x-search-x-python-blr')).toBeVisible();
    await expect(page.getByTestId('reddit-community-developersIndia')).toBeVisible();
    await expect(page.getByText('LinkedIn Search Shortcuts')).toBeVisible();

    // 2. Capture a DailyFreshJobs post without official apply URL -> marked unverified lead
    await page.getByTestId('capture-dailyfreshjobs-btn').click();
    await page.locator('input[name="title"]').fill('Python Developer Fresher');
    await page.locator('input[name="sourceUrl"]').fill('https://www.instagram.com/reel/dailyfresh123/');
    await page.locator('input[name="location"]').fill('Bengaluru');
    await page.locator('textarea[name="description"]').fill('2027 batch Python and SQL hiring lead from reel.');
    await page.getByRole('button', { name: 'Save Job' }).click();

    // Switch back to Jobs tab and inspect the captured social lead
    await page.getByRole('button', { name: /^Jobs \(/ }).click();
    const leadCard = page.locator('.mvp-job-card', { hasText: 'Python Developer Fresher' });
    await expect(leadCard).toBeVisible();
    await expect(leadCard).toContainText('Social lead — unverified');
    await expect(leadCard.getByRole('link', { name: /Open original post/i })).toBeVisible();
    await expect(leadCard.getByRole('link', { name: /Open employer application/i })).toHaveCount(0);

    // Verify lead via button
    await leadCard.getByRole('button', { name: 'Verify lead' }).click();
    await expect(leadCard).toContainText('manually_confirmed');

    // 3. Test source filter & Clear filters
    await page.getByLabel('Filter by Source').selectOption('dailyfreshjobs');
    await expect(leadCard).toBeVisible();
    await page.getByTestId('clear-filters-btn').click();
    await expect(page.getByTestId('jobs-result-count')).toBeVisible();

    // 4. Open Inspect drawer -> Add related contact -> prefilled Outreach form -> save -> Open Linked Job
    await leadCard.getByRole('button', { name: 'Inspect & AI' }).click();
    await page.getByTestId('add-related-contact-btn').click();

    await expect(page.getByTestId('outreach-form')).toBeVisible();
    await page.getByTestId('outreach-form').locator('input[name="name"]').fill('Sneha Patel');
    await page.getByRole('button', { name: 'Save Contact' }).click();

    const contactCard = page.locator('.card', { hasText: 'Sneha Patel' });
    await expect(contactCard).toBeVisible();
    await contactCard.getByRole('button', { name: 'Open Linked Job →' }).click();
    await expect(page.getByTestId('job-detail-drawer')).toBeVisible();
  });
});
