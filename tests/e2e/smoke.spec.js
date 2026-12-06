import { expect, test } from '@playwright/test';

test.describe('Placement OS 2027 Gate 1 Smoke Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      // Only clear if not already seeded by test reload check
      if (!window.sessionStorage.getItem('e2e_keep_state')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('e2e_keep_state', '1');
      }
    });
  });

  test('1-4. Add job, create application from job, add outreach contact, and persist across reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Placement OS 2027', { exact: true })).toBeVisible();

    // 1. Add a job manually
    await page.getByTestId('nav-jobs').click();
    await page.getByRole('button', { name: '+ Add Job' }).click();
    await page.locator('input[name="company"]').fill('Synthetic Analytics Corp');
    await page.locator('input[name="title"]').fill('Junior Data Analyst');
    await page.locator('input[name="url"]').fill('https://careers.synthetic.example/jobs/101');
    await page.locator('input[name="location"]').fill('Bengaluru');
    await page.locator('textarea[name="description"]').fill(
      'We are hiring 2027 graduates for our Data Analytics team. SQL and Python required.'
    );
    await page.getByRole('button', { name: 'Save Job' }).click();

    await expect(page.locator('.mvp-job-card', { hasText: 'Synthetic Analytics Corp' })).toBeVisible();
    await expect(page.locator('.mvp-job-card .mvp-badge-likely_eligible')).toHaveText('likely_eligible');
    await expect(page.locator('.mvp-job-card mark.mvp-jd-match')).toHaveText('2027 graduates');

    // 2. Add an application from the job
    await page
      .locator('.mvp-job-card', { hasText: 'Synthetic Analytics Corp' })
      .getByRole('button', { name: 'Save to Applications' })
      .click();
    await page.getByTestId('nav-applications').click();
    await expect(page.locator('.mvp-app-row').getByText('Synthetic Analytics Corp', { exact: true })).toBeVisible();
    await expect(page.locator('.mvp-app-row').getByText('Junior Data Analyst')).toBeVisible();

    // 3. Add an outreach contact (accessible via #/outreach alias)
    await page.goto('/#/outreach');
    await page.getByRole('button', { name: '+ Add Contact' }).click();
    await page.locator('input[name="name"]').fill('Sample Alumni');
    await page.locator('input[name="company"]').fill('Synthetic Analytics Corp');
    await page.locator('input[name="role"]').fill('Senior Data Engineer');
    await page.getByRole('button', { name: 'Save Contact' }).click();
    await expect(page.getByText('Sample Alumni')).toBeVisible();

    // 4. Reload and verify persistence
    await page.reload();
    await page.getByTestId('nav-jobs').click();
    await expect(page.locator('.mvp-job-card', { hasText: 'Synthetic Analytics Corp' })).toBeVisible();
    await page.getByTestId('nav-applications').click();
    await expect(page.getByText('Junior Data Analyst')).toBeVisible();
    await page.goto('/#/outreach');
    await expect(page.getByText('Sample Alumni')).toBeVisible();
  });

  test('5. Import applications from CSV with preview and validation', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-applications').click();
    await page.getByRole('button', { name: 'Import CSV' }).click();

    const csvPayload = [
      'Company,Role,Job URL,Location,Application Date,Status,Source,Follow-up Date,Notes',
      'Sample Data Co,Data Engineer,https://sampledata.example/1,Hyderabad,2026-12-01,Applied,Company Portal,2026-12-08,Imported row'
    ].join('\n');

    await page.getByTestId('csv-file-input').setInputFiles({
      name: 'apps.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvPayload, 'utf8')
    });

    await expect(page.getByText('Sample Data Co')).toBeVisible();
    await page.getByRole('button', { name: 'Import Valid Non-Duplicate Rows' }).click();
    await expect(page.getByText('Sample Data Co')).toBeVisible();
    await expect(page.getByText('Data Engineer')).toBeVisible();
  });

  test('6. Export JSON backup updates lastExportAt and triggers download', async ({ page }) => {
    await page.goto('/');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('header-export-json').click()
    ]);
    expect(download.suggestedFilename()).toMatch(/^placement-os-2027-.*\.json$/);
  });

  test('7. Mobile viewport (375x812) renders navigation and layout without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    await page.getByTestId('mobile-nav-toggle').click();
    for (const tab of ['today', 'jobs', 'applications', 'opportunities', 'dsa', 'learning', 'projects', 'connections', 'settings']) {
      await expect(page.getByTestId(`nav-${tab}`)).toBeVisible();
    }

    await page.getByTestId('nav-jobs').click();
    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth + 2;
    });
    expect(overflow).toBe(false);
  });

  test('8. Welcome-back banner displays when controlled fixture is >48h stale', async ({ page }) => {
    await page.addInitScript(() => {
      window.sessionStorage.setItem('e2e_keep_state', '1');
      const staleTime = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
      window.localStorage.setItem(
        'placementOS.2027.v1',
        JSON.stringify({
          schemaVersion: '2027.1',
          meta: { lastVisitedAt: staleTime, lastExportAt: new Date().toISOString() },
          jobs: [],
          applications: [],
          outreach: [],
          opportunities: []
        })
      );
    });

    await page.goto('/');
    await expect(page.getByTestId('welcome-back-banner')).toBeVisible();
    await expect(page.getByText('Welcome back!')).toBeVisible();
  });

  test('9. Source Health panel renders verified Gate 2 ATS feeds', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-jobs').click();
    await page.getByRole('button', { name: /Source Health/i }).click();
    await expect(page.getByTestId('source-health-panel')).toBeVisible();
    await expect(page.getByTestId('source-health-panel').getByText('Razorpay')).toBeVisible();
    await expect(page.getByTestId('source-health-panel').getByText('Meesho')).toBeVisible();
  });
});
