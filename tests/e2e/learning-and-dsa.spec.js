import { expect, test } from '@playwright/test';

test.describe('Unit 08 — Learning Roadmap, DSA Pattern Map, Revisions & Playlist Progress', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('e2e_keep_unit08')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('e2e_keep_unit08', '1');
      }
    });
  });

  test('tracks DSA attempts/patterns/intervals and Learning roadmap + local playlist checkboxes across reload', async ({ page }) => {
    await page.goto('/');

    // 1. DSA Pattern Map + append-only attempts + transparent Weak rule
    await page.getByTestId('nav-dsa').click();
    await expect(page.getByText('DSA Tracker & Pattern Map')).toBeVisible();

    await page.getByTestId('toggle-dsa-form-btn').click();
    await page.locator('input[name="title"]').fill('Two Sum');
    await page.locator('select[name="primaryPattern"]').selectOption('Arrays & Hashing');
    await page.locator('select[name="solveType"]').selectOption('viewed_solution');
    await page.getByRole('button', { name: 'Save Attempt' }).click();

    // 1 attempt -> Insufficient data (not Weak)
    await expect(page.getByTestId('pattern-row-Arrays & Hashing')).toContainText('Insufficient data');

    // Add 2nd problem solved with hint -> 0/2 = 0% -> Weak
    await page.getByTestId('toggle-dsa-form-btn').click();
    await page.locator('input[name="title"]').fill('Contains Duplicate');
    await page.locator('select[name="primaryPattern"]').selectOption('Arrays & Hashing');
    await page.locator('select[name="solveType"]').selectOption('hint_used');
    await page.getByRole('button', { name: 'Save Attempt' }).click();

    await expect(page.getByTestId('pattern-row-Arrays & Hashing')).toContainText('Weak');
    await expect(page.getByTestId('pattern-row-Arrays & Hashing')).toContainText('0/2 (0%)');

    // Update spaced repetition intervals
    await page.getByTestId('revision-intervals-input').fill('2, 5, 10');
    await page.getByRole('button', { name: 'Save Intervals' }).click();
    await expect(page.getByTestId('dsa-revision-queue')).toContainText('2, 5, 10 days');

    // 2. Learning Roadmap, Playlists (manual fallback + checkbox persistence), and Resource Catalogue
    await page.getByTestId('nav-learning').click();
    await expect(page.getByText('Learning Roadmap & Playlist Progress')).toBeVisible();

    await page.getByTestId('load-starter-roadmap-btn').click();
    await expect(page.locator('[data-testid^="learning-item-"]')).toHaveCount(16);
    await expect(
      page.locator('[data-testid^="learning-item-"]', { hasText: 'Python fundamentals' }).first()
    ).toBeVisible();
    await expect(
      page.locator('[data-testid^="learning-item-"]', { hasText: 'C fundamentals' }).first()
    ).toBeVisible();

    // Switch to Playlists tab and test manual playlist + local checkbox persistence
    await page.getByTestId('learning-tab-playlists').click();
    await page
      .getByTestId('playlist-url-input')
      .fill('https://www.youtube.com/playlist?list=PLBlnK6fEyqRggZZgYpPMUxdY1CYkZtARR');
    await page.getByTestId('playlist-title-input').fill('Neso Academy C Playlist');
    await page.getByRole('button', { name: '+ Add / Import Playlist' }).click();

    const plCard = page.locator('[data-testid^="playlist-card-"]', { hasText: 'Neso Academy C Playlist' });
    await expect(plCard).toBeVisible();
    await plCard.locator('input[name="vTitle"]').fill('Lecture 1: Intro to C');
    await plCard.getByRole('button', { name: '+ Add Video Manually' }).click();

    const checkbox = plCard.locator('input[type="checkbox"]').first();
    await checkbox.check();
    await expect(plCard).toContainText('1/1 (100%)');

    // Switch to Resource Catalogue and check honest verification labels
    await page.getByTestId('learning-tab-resources').click();
    await expect(page.getByTestId('resource-row-CodeWithHarry Python')).toContainText('unverified');
    await expect(page.getByTestId('resource-row-C LeetCode Practice Playlist')).toContainText('link_pending');

    // Reload and verify persistence across both views
    await page.reload();
    await expect(page.getByTestId('view-learning-shell')).toBeVisible();
    await page.getByTestId('learning-tab-playlists').click();
    await expect(page.locator('[data-testid^="playlist-card-"]', { hasText: 'Neso Academy C Playlist' })).toContainText('1/1 (100%)');

    await page.getByTestId('nav-dsa').click();
    await expect(page.getByTestId('pattern-row-Arrays & Hashing')).toContainText('Weak');
    await expect(page.getByTestId('dsa-attempts-total')).toHaveText('2');
  });
});
