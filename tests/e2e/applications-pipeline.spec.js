import { expect, test } from '@playwright/test';

test.describe('Unit 07 Applications, Assessments, Interviews & Offers', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('e2e_keep_unit07')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('e2e_keep_unit07', '1');
      }
    });
  });

  test('external apply link asks before marking Applied, syncs Top 10, logs Assessment/Interview/Offer', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-jobs').click();

    // Add a qualifying entry-level Bengaluru job
    await page.getByRole('button', { name: '+ Add Job' }).click();
    await page.locator('input[name="company"]').fill('FinTech Bengaluru');
    await page.locator('input[name="title"]').fill('Associate Data Engineer');
    await page.locator('input[name="url"]').fill('https://fintech.example/jobs/777');
    await page.locator('input[name="location"]').fill('Bengaluru');
    await page
      .locator('textarea[name="description"]')
      .fill('Hiring 2027 B.Tech graduates for Data Engineering (SQL, Python, ETL pipelines).');
    await page.getByRole('button', { name: 'Save Job' }).click();

    const top10Card = page
      .getByTestId('top10-jobs-panel')
      .locator('.mvp-checkpoint-card', { hasText: 'Associate Data Engineer' });
    await expect(top10Card).toBeVisible();

    // Click Apply Link -> popup opens (ignore navigation target page)
    const popupPromise = page.waitForEvent('popup').catch(() => null);
    await top10Card.getByRole('link', { name: 'Apply Link ↗' }).click();
    await popupPromise;

    await expect(page.getByTestId('apply-confirmation-dialog')).toBeVisible();
    await expect(page.getByText('Did you submit this application?')).toBeVisible();

    // Decline confirmation -> job must stay in Top 10
    await page.getByTestId('confirm-applied-no').click();
    await expect(top10Card).toBeVisible();

    // Open again and confirm submission
    const popupPromise2 = page.waitForEvent('popup').catch(() => null);
    await top10Card.getByRole('link', { name: 'Apply Link ↗' }).click();
    await popupPromise2;

    await page.getByTestId('apply-confirm-resume').fill('Resume_DE_2027.pdf');
    await page.getByTestId('confirm-applied-yes').click();

    // Applied job leaves Top 10 immediately
    await expect(top10Card).toHaveCount(0);

    // Go to Applications view -> verify Applied, add Assessment + Interview + Offer details
    await page.getByTestId('nav-applications').click();
    const row = page.locator('.mvp-app-row', { hasText: 'FinTech Bengaluru' });
    await expect(row).toBeVisible();
    await expect(row.getByText('Submitted ✓')).toBeVisible();

    // Expand Process drawer
    await row.getByRole('button', { name: /Process/ }).click();
    const drawer = page.getByTestId('app-details-drawer');
    await expect(drawer).toBeVisible();
    await drawer.locator('input[name="platform"]').fill('HackerRank');
    await drawer.locator('input[name="topics"]').fill('SQL, Python');
    await drawer.getByRole('button', { name: '+ Log Assessment' }).click();
    await expect(drawer.getByText('HackerRank')).toBeVisible();

    // Switch to Interviews tab and log Interview
    await drawer.getByRole('button', { name: /Interviews/ }).click();
    await drawer.locator('input[name="selfAssessment"]').fill('Clear SQL joins explanation');
    await drawer.getByRole('button', { name: '+ Log Interview' }).click();
    await expect(drawer.getByText('Clear SQL joins explanation')).toBeVisible();
    await page.getByTestId('app-details-drawer-close').click();

    // Transition to Offer and save compensation components
    await row.getByLabel('Status for FinTech Bengaluru Associate Data Engineer').selectOption('Offer');
    await expect(page.getByTestId('offer-workflow-banner')).toBeVisible();
    await page.getByRole('button', { name: 'Record Offer Terms' }).click();
    await page.locator('input[name="fixedPay"]').fill('₹9.5 LPA');
    await page.locator('input[name="variablePay"]').fill('₹1.5 LPA');
    await page.locator('input[name="ctc"]').fill('₹11 LPA');
    await page.locator('input[name="bondAgreement"]').fill('No bond');
    await page.getByRole('button', { name: 'Save Terms' }).click();

    await expect(page.getByTestId('offer-comparison-table')).toContainText('₹9.5 LPA');
    await expect(page.getByTestId('offer-comparison-table')).toContainText('No bond');

    // Reload and verify persistence
    await page.reload();
    await page.getByTestId('nav-applications').click();
    await expect(page.getByTestId('offer-comparison-table')).toContainText('₹9.5 LPA');
  });
});
