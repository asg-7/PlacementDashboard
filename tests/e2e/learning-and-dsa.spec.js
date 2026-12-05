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

    // 1. DSA Mindmap is the default landing view
    await page.getByTestId('nav-dsa').click();
    await expect(page.getByText('DSA Tracker & Pattern Map')).toBeVisible();
    await expect(page.getByTestId('dsa-mindmap-panel')).toBeVisible();

    // Open a leaf technique in DSA Mindmap and mark a question Independent directly
    await page.getByTestId('mindmap-leaf-array-two-pointer-opposite').click();
    await expect(page.getByTestId('mindmap-leaf-drawer')).toBeVisible();
    await page.getByTestId('mindmap-solve-indep-nc-011').click();
    await expect(page.getByTestId('mindmap-leaf-array-two-pointer-opposite')).toContainText('1/');

    // Switch to Pattern Health sub-tab
    await page.getByTestId('dsa-subtab-health').click();
    await expect(page.getByTestId('pattern-row-Two Pointers')).toContainText('1/1');

    // Log 1st problem with viewed_solution -> Insufficient data (not Weak)
    await page.getByTestId('toggle-dsa-form-btn').click();
    await page.locator('input[name="title"]').fill('Two Sum');
    await page.locator('select[name="primaryPattern"]').selectOption('Arrays & Hashing');
    await page.locator('select[name="solveType"]').selectOption('viewed_solution');
    await page.getByRole('button', { name: 'Save Attempt' }).click();
    await expect(page.getByTestId('pattern-row-Arrays & Hashing')).toContainText('Insufficient data');

    // Add 2nd problem solved with hint -> 0/2 = 0% -> Weak
    await page.getByTestId('toggle-dsa-form-btn').click();
    await page.locator('input[name="title"]').fill('Contains Duplicate');
    await page.locator('select[name="primaryPattern"]').selectOption('Arrays & Hashing');
    await page.locator('select[name="solveType"]').selectOption('hint_used');
    await page.getByRole('button', { name: 'Save Attempt' }).click();

    await expect(page.getByTestId('pattern-row-Arrays & Hashing')).toContainText('Weak');
    await expect(page.getByTestId('pattern-row-Arrays & Hashing')).toContainText('0/2 (0%)');

    // Switch to Revision Queue sub-tab and update spaced repetition intervals
    await page.getByTestId('dsa-subtab-revision').click();
    await page.getByTestId('revision-intervals-input').fill('2, 5, 10');
    await page.getByRole('button', { name: 'Save Intervals' }).click();
    await expect(page.getByTestId('dsa-revision-queue')).toContainText('2, 5, 10 days');

    // 2. Learning Tab: Playlists is default, plus Roadmap (18 subjects) and Library & Links
    await page.getByTestId('nav-learning').click();
    await expect(page.getByText('Learning Roadmap & Playlist Progress')).toBeVisible();

    // Switch to Roadmap sub-tab and load 18-subject starter roadmap
    await page.getByTestId('learning-tab-roadmap').click();
    await page.getByTestId('load-starter-roadmap-btn').click();
    await expect(page.locator('[data-testid^="learning-item-"]')).toHaveCount(18);
    await expect(
      page.locator('[data-testid^="learning-item-"]', { hasText: 'Python fundamentals' }).first()
    ).toBeVisible();
    await expect(
      page.locator('[data-testid^="learning-item-"]', { hasText: 'Web Development' }).first()
    ).toBeVisible();

    // Switch back to Playlists tab and test manual playlist + local checkbox persistence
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

    const checkbox = plCard.locator('[data-testid^="video-checkbox-"]').first();
    await checkbox.check();
    await expect(plCard).toContainText('1 / 1 videos done (100%)');

    // Switch to Library & Links and check honest verification labels
    await page.getByTestId('learning-tab-library').click();
    await expect(page.getByTestId('resource-row-res_striver_a2z_sheet')).toContainText('seen_in_source');
    await expect(page.getByTestId('resource-row-res_love_babbar_dsa')).toContainText('link_pending');

    // Reload and verify persistence across both views (Playlists is default on Learning!)
    await page.reload();
    await expect(page.getByTestId('view-learning-shell')).toBeVisible();
    await expect(page.locator('[data-testid^="playlist-card-"]', { hasText: 'Neso Academy C Playlist' })).toContainText('1 / 1 videos done (100%)');

    await page.getByTestId('nav-dsa').click();
    await expect(page.getByTestId('mindmap-cat-array')).toContainText('(1/');
    await expect(page.getByTestId('dsa-attempts-total')).toHaveText('3');
    await page.getByTestId('dsa-subtab-health').click();
    await expect(page.getByTestId('pattern-row-Arrays & Hashing')).toContainText('Weak');
  });

  test('saves LeetCode/HackerRank handles, auto-maps pasted solved Qs into Mindmap patterns, and loads seeded playlists', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('nav-dsa').click();

    await expect(page.getByTestId('mindmap-cat-matrix')).toBeVisible();
    await expect(page.getByTestId('mindmap-cat-math-number-theory')).toBeVisible();

    await page.getByTestId('dsa-subtab-sync').click();
    await page.getByTestId('dsa-leetcode-handle').fill('anubhav_lc');
    await page.getByTestId('dsa-hackerrank-handle').fill('anubhav_hr');
    await page.getByTestId('save-dsa-profiles-btn').click();

    await page.getByTestId('dsa-batch-textarea').fill('https://leetcode.com/problems/valid-parentheses/');
    await page.getByTestId('dsa-batch-submit-btn').click();
    await page.getByTestId('dsa-subtab-health').click();
    await expect(page.getByTestId('pattern-row-Stack')).toContainText('1/1');

    await page.getByTestId('nav-learning').click();
    await page.getByTestId('load-curated-playlists-btn').click();
    await expect(page.locator('[data-testid^="playlist-card-"]', { hasText: 'Striver Recursion Series' })).toBeVisible();

    await page.reload();
    await page.getByTestId('nav-dsa').click();
    await page.getByTestId('dsa-subtab-sync').click();
    await expect(page.getByTestId('dsa-leetcode-handle')).toHaveValue('anubhav_lc');
    await expect(page.getByTestId('dsa-hackerrank-handle')).toHaveValue('anubhav_hr');
  });
});
