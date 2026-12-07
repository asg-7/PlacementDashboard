import { expect, test } from '@playwright/test';

test.describe('Applications Excel-style Spreadsheet View', () => {
  test('defaults to spreadsheet, supports sorting, column filters, column visibility, inline edit, bulk status, and Kanban switch', async ({
    page
  }) => {
    await page.goto('/');
    await page.getByTestId('nav-applications').click();

    // 1. Defaults to spreadsheet view
    await expect(page.getByTestId('apps-view-sheet')).toHaveClass(/btn-primary/);

    // Add two applications via modal so spreadsheet has multiple rows to sort/filter/bulk-edit
    for (const entry of [
      { company: 'AlphaPay', role: 'Backend Intern', nextAction: 'Send portfolio' },
      { company: 'ZetaMetrics', role: 'Data Analyst', nextAction: 'Prepare SQL' }
    ]) {
      await page.getByRole('button', { name: '+ Add Application' }).click();
      await page.locator('input[name="company"]').fill(entry.company);
      await page.locator('input[name="role"]').fill(entry.role);
      await page.locator('input[name="nextAction"]').fill(entry.nextAction);
      await page.getByRole('button', { name: 'Save Application' }).click();
    }

    const table = page.getByTestId('applications-spreadsheet');
    await expect(table).toBeVisible();

    const alphaRow = page.locator('.mvp-app-row', { hasText: 'AlphaPay' });
    const zetaRow = page.locator('.mvp-app-row', { hasText: 'ZetaMetrics' });
    await expect(alphaRow).toBeVisible();
    await expect(zetaRow).toBeVisible();

    // 2. Column sorting (Company ascending -> AlphaPay precedes ZetaMetrics; desc -> ZetaMetrics precedes AlphaPay)
    await page.getByTestId('sheet-sort-company').click();
    await page.getByTestId('sheet-sort-company').click();
    const firstCompanyText = await page.locator('.mvp-app-row').first().textContent();
    expect(firstCompanyText).toContain('ZetaMetrics');

    // 3. Column visibility toggle reveals Location column (menu closes via Done)
    await page.getByTestId('column-visibility-btn').click();
    await page.getByTestId('column-visibility-menu').getByLabel('Location').check();
    await expect(page.getByTestId('sheet-sort-location')).toBeVisible();
    await page.getByTestId('column-visibility-menu').getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('column-visibility-menu')).toHaveCount(0);

    // 4. Per-column filter narrows down to AlphaPay
    await page.getByTestId('toggle-col-filters-btn').click();
    await page.getByLabel('Column filter Company').fill('AlphaPay');
    await expect(alphaRow).toBeVisible();
    await expect(zetaRow).toHaveCount(0);
    await page.getByTestId('clear-col-filters-btn').click();
    await expect(zetaRow).toBeVisible();

    // 5. Double-click inline cell edit on Next action
    await alphaRow.getByText('Send portfolio').dblclick();
    const inlineInput = page.getByLabel('Edit Next action for AlphaPay Backend Intern');
    await inlineInput.fill('Follow up Friday');
    await inlineInput.press('Enter');
    await expect(alphaRow).toContainText('Follow up Friday');

    // 6. Bulk row selection & status update
    await page.getByLabel('Select AlphaPay Backend Intern').check();
    await page.getByLabel('Select ZetaMetrics Data Analyst').check();
    await expect(page.getByTestId('sheet-bulk-actions')).toContainText('2 row(s) selected');
    await page.getByLabel('Bulk status target').selectOption('Assessment');
    await page.getByTestId('bulk-apply-status-btn').click();
    await expect(alphaRow.getByLabel('Status for AlphaPay Backend Intern')).toHaveValue('Assessment');
    await expect(zetaRow.getByLabel('Status for ZetaMetrics Data Analyst')).toHaveValue('Assessment');

    // 7. Right-side details drawer opens on Process click and closes cleanly
    await alphaRow.getByRole('button', { name: /Process/ }).click();
    await expect(page.getByTestId('app-details-drawer')).toBeVisible();
    await page.getByTestId('app-details-drawer-close').click();
    await expect(page.getByTestId('app-details-drawer')).toHaveCount(0);

    // 8. Kanban alternative view still works and persists cleanly when switched back
    await page.getByTestId('apps-view-kanban').click();
    await expect(page.getByTestId('applications-spreadsheet')).toHaveCount(0);
    await page.getByTestId('apps-view-sheet').click();
    await expect(page.getByTestId('applications-spreadsheet')).toBeVisible();
  });
});
