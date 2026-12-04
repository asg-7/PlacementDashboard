import { expect, test } from '@playwright/test';

test.describe('Unit 02 — Backup Reminder, Restore Preview & Conflict Confirmation', () => {
  test('1. Export JSON, wipe storage, preview restore, and recover applications', async ({ page }) => {
    await page.goto('/');

    // Add an application directly
    await page.getByTestId('nav-applications').click();
    await page.getByRole('button', { name: '+ Add Application' }).click();
    await page.locator('input[name="company"]').fill('Restore Drill Corp');
    await page.locator('input[name="role"]').fill('Data Engineer');
    await page.locator('select[name="status"]').selectOption('Applied');
    await page.getByRole('button', { name: 'Save Application' }).click();
    await expect(page.getByText('Restore Drill Corp')).toBeVisible();

    // Export JSON backup
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('header-export-json').click()
    ]);
    const path = await download.path();
    const fs = await import('node:fs');
    const exportedJson = fs.readFileSync(path, 'utf8');

    // Wipe browser storage and reload
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await page.getByTestId('nav-applications').click();
    await expect(page.getByText('Restore Drill Corp')).not.toBeVisible();

    // Go to Settings, upload backup, inspect preview, and restore safely
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('restore-json-input').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(exportedJson, 'utf8')
    });

    await expect(page.getByTestId('restore-preview-panel')).toBeVisible();
    await page.getByTestId('restore-safe-merge-btn').click();
    await expect(page.getByTestId('restore-import-report')).toBeVisible();

    // Confirm restored application persists across reload
    await page.reload();
    await page.getByTestId('nav-applications').click();
    await expect(page.getByText('Restore Drill Corp')).toBeVisible();
  });

  test('2. Rejects unsupported future schema version and shows 10-mutation backup reminder', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'placementOS.2027.v1',
        JSON.stringify({
          schemaVersion: '2027.3',
          meta: {
            lastVisitedAt: new Date().toISOString(),
            lastExportAt: new Date().toISOString(),
            mutationsSinceLastExport: 10
          },
          jobs: [],
          applications: []
        })
      );
    });

    await page.goto('/');
    await expect(page.getByTestId('export-reminder-banner')).toBeVisible();
    await expect(page.getByTestId('export-reminder-banner')).toContainText('10 new change(s)');

    await page.getByTestId('nav-settings').click();
    await page.getByTestId('restore-json-input').setInputFiles({
      name: 'future.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ schemaVersion: '2029.1', jobs: [] }), 'utf8')
    });
    await expect(page.getByTestId('restore-error-banner')).toBeVisible();
    await expect(page.getByTestId('restore-error-banner')).toContainText('Unsupported backup schemaVersion');
  });
});
