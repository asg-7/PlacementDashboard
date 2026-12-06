import { expect, test } from '@playwright/test';

const PRIMARY_ROUTES = ['today', 'jobs', 'applications', 'dsa', 'learning', 'projects', 'connections'];

test.describe('Unit 11 — Connections Health, Responsive Viewport Matrix & Accessibility', () => {
  test('renders truthful Connections matrix, status filters, and company registry search', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-connections').click();
    await expect(page.getByTestId('connections-health-matrix')).toBeVisible();

    await expect(page.getByTestId('connection-row-job-boards-manual-capture')).toContainText(
      'Manual capture available'
    );
    await expect(page.getByTestId('connection-row-serverless-url-intake')).toContainText(
      'Partially supported'
    );

    // Filter matrix by Manual capture available
    await page.getByTestId('conn-filter-Manual capture available').click();
    await expect(page.getByTestId('connection-row-job-boards-manual-capture')).toBeVisible();
    await expect(page.getByTestId('connection-row-public-ats-feeds')).toHaveCount(0);

    // Filter Company Registry cleanly
    await page.getByLabel('Filter companies in registry').fill('Razorpay');
    await expect(page.getByTestId('company-registry-panel')).toContainText('Razorpay');
  });

  test('all 7 primary routes fit cleanly with zero horizontal overflow at mobile (375x812) and desktop (1280x800)', async ({ page }) => {
    for (const vp of [
      { width: 375, height: 812 },
      { width: 1280, height: 800 }
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/');

      for (const route of PRIMARY_ROUTES) {
        if (vp.width <= 767) {
          await page.getByTestId('mobile-nav-toggle').click();
        }
        await page.getByTestId(`nav-${route}`).click();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2
        );
        expect(overflow, `Overflow at ${vp.width}x${vp.height} on #/${route}`).toBe(false);
      }

      // Check nav button tap target size inside mobile drawer
      if (vp.width <= 400) {
        await page.getByTestId('mobile-nav-toggle').click();
        const box = await page.getByTestId('nav-connections').boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(34);
        await page.keyboard.press('Escape');
      }
    }
  });

  test('supports keyboard-only navigation and Escape closing ApplyConfirmationDialog', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-jobs').click();

    await page.getByRole('button', { name: '+ Add Job' }).click();
    await page.locator('input[name="company"]').fill('Keyboard Corp');
    await page.locator('input[name="title"]').fill('Associate Backend Engineer');
    await page.locator('input[name="url"]').fill('https://keyboard.example/jobs/1');
    await page.locator('input[name="location"]').fill('Bengaluru');
    await page.locator('textarea[name="description"]').fill('2027 graduates Python REST API.');
    await page.getByRole('button', { name: 'Save Job' }).click();

    const popupPromise = page.waitForEvent('popup').catch(() => null);
    await page
      .locator('.mvp-job-card', { hasText: 'Keyboard Corp' })
      .getByRole('link', { name: 'Open URL' })
      .click();
    await popupPromise;

    await expect(page.getByTestId('apply-confirmation-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('apply-confirmation-dialog')).toHaveCount(0);
  });
});
