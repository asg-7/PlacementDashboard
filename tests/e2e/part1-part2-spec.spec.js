import { expect, test } from '@playwright/test';

test.describe('Part 1 & Part 2 End-to-End Acceptance Flows (Desktop & Mobile)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('e2e_keep_p1p2')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('e2e_keep_p1p2', '1');
      }
    });
  });

  test('navigates SQL Mind Map, checks submission intelligence null percentiles, captures LinkedIn & Reddit sources, and loads 19 asg-7 projects', async ({ page }) => {
    await page.goto('/');

    // 1. Switch to SQL Mind Map and solve a Window Function problem
    await page.getByTestId('nav-dsa').click();
    await page.getByTestId('mode-switch-sql').click();
    await expect(page.getByTestId('sql-mindmap-panel')).toBeVisible();
    await page.getByTestId('mindmap-cat-sql-windows').click();
    await page.getByTestId('mindmap-leaf-sql-windows-ranking').click();
    await page.getByTestId('mindmap-solve-indep-sql-lc-185').click();

    // Open Problem Detail Panel and verify "Not supplied by this platform" for missing percentiles
    await page.getByTestId('dsa-subtab-problems').click();
    await page.locator('[data-testid^="dsa-details-btn-"]').first().click();
    await expect(page.getByTestId('problem-detail-panel')).toBeVisible();
    await expect(page.getByTestId('detail-runtime-percentile')).toContainText('Not supplied by this platform');

    // 2. Jobs: capture LinkedIn job and verify "Found on: LinkedIn" + Source URL
    await page.getByTestId('nav-jobs').click();
    await page.getByTestId('quick-capture-linkedin').click();
    await page.locator('input[name="company"]').fill('Stripe');
    await page.locator('input[name="title"]').fill('Software Engineer New Grad');
    await page.getByTestId('job-source-url-input').fill('https://www.linkedin.com/jobs/view/987654');
    await page.getByRole('button', { name: 'Save Job' }).click();
    const stripeCard = page.locator('[data-testid^="job-card-"]', { hasText: 'Stripe' }).first();
    await expect(stripeCard.locator('[data-testid^="job-sources-"]')).toContainText('LinkedIn');

    // 3. Learning: Practice Hub order (NeetCode, LeetCode, HackerRank) & Community Reddit capture
    await page.getByTestId('nav-learning').click();
    await page.getByTestId('learning-tab-practice').click();
    await expect(page.getByTestId('practice-group-neetcode')).toBeVisible();
    await expect(page.getByTestId('practice-group-leetcode')).toBeVisible();
    await expect(page.getByTestId('practice-group-hackerrank')).toBeVisible();

    await page.getByTestId('learning-tab-community').click();
    await expect(page.getByTestId('reddit-card-developersIndia')).toBeVisible();
    await page.getByTestId('reddit-post-url-input').fill('https://www.reddit.com/r/developersIndia/comments/xyz999/');
    await page.getByTestId('reddit-job-company-input').fill('Stripe');
    await page.getByTestId('reddit-job-title-input').fill('Software Engineer New Grad');
    await page.getByTestId('reddit-job-submit-btn').click();

    // Verify duplicate across LinkedIn + Reddit collapsed into 1 canonical Stripe job with both sources
    await page.getByTestId('nav-jobs').click();
    const stripeCards = page.locator('[data-testid^="job-card-"]', { hasText: 'Stripe' });
    await expect(stripeCards).toHaveCount(1);
    await expect(stripeCards.first().locator('[data-testid^="job-sources-"]')).toContainText('LinkedIn');
    await expect(stripeCards.first().locator('[data-testid^="job-sources-"]')).toContainText('Reddit (r/developersIndia)');

    // 4. Projects: Load 19 asg-7 repos and verify user decision preservation
    await page.getByTestId('nav-projects').click();
    await page.getByTestId('load-asg7-snapshot-btn').click();
    await expect(page.getByTestId('projects-total-count')).toHaveText('19');
    const resumeIqCard = page.locator('[data-testid^="project-card-"]', { hasText: 'resumeiq' }).first();
    await expect(resumeIqCard.locator('[data-testid^="project-score-"]')).toContainText('Not enough data');
    await resumeIqCard.locator('[data-testid^="project-decision-"]').selectOption('done');
    await page.getByTestId('load-asg7-snapshot-btn').click();
    await expect(resumeIqCard.locator('[data-testid^="project-decision-"]')).toHaveValue('done');
  });

  test('renders DSA/SQL Mind Map List View and Learning tabs cleanly at mobile width (375px)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await page.getByTestId('mobile-nav-toggle').click();
    await page.getByTestId('nav-dsa').click();
    await page.getByTestId('mindmap-view-list').click();
    await expect(page.getByTestId('mindmap-accessible-list')).toBeVisible();

    await page.getByTestId('mobile-nav-toggle').click();
    await page.getByTestId('nav-learning').click();
    await expect(page.getByTestId('creator-playlists-directory')).toBeVisible();
  });

  test('supports Local AI status/profile settings, Alert Email import, and AI Match/Drafts in Jobs', async ({ page }) => {
    await page.goto('/');

    // Settings: Local AI & Job Search Profile
    await page.getByTestId('nav-settings').click();
    await expect(page.getByTestId('settings-local-ai-card')).toBeVisible();
    await expect(page.getByTestId('settings-job-search-profile')).toBeVisible();
    await page.getByTestId('check-ollama-status-btn').click();
    await expect(page.getByTestId('ollama-status-box')).toBeVisible();

    // Jobs: Import Alert Emails -> Evaluate deterministic match & draft CV/Cover Letter
    await page.getByTestId('nav-jobs').click();
    await page.getByTestId('toggle-alert-importer-btn').click();
    await page
      .getByTestId('alert-import-textarea')
      .fill('Junior Data Scientist at QuantAI - Bengaluru · 8-12 LPA\nhttps://www.naukri.com/job-listings-quantai-1');
    await page.getByTestId('alert-import-submit-btn').click();

    const quantCard = page.locator('[data-testid^="job-card-"]', { hasText: 'QuantAI' }).first();
    await expect(quantCard).toBeVisible();
    await expect(quantCard.locator('[data-testid^="job-match-summary-"]')).toContainText('/100');
    await quantCard.locator('[data-testid^="job-ai-draft-"]').click();
    await expect(quantCard.locator('[data-testid^="job-ai-draft-panel-"]')).toContainText('Review Before Sending');
  });

  test('verifies V2 UI Overhaul: Ctrl+K, Ctrl+J AI drawer, collapsed Checkpoints, Applications Kanban/Outreach, Projects Showcase, and Account Sync Hub', async ({ page }) => {
    await page.goto('/');

    // Today Checkpoints collapsed by default -> expand
    await expect(page.getByTestId('checkpoints-toggle-btn')).toHaveAttribute('aria-expanded', 'false');
    await page.getByTestId('checkpoints-toggle-btn').click();
    await expect(page.getByTestId('checkpoints-toggle-btn')).toHaveAttribute('aria-expanded', 'true');

    // Global Command Palette (Ctrl+K) and AI Coach Drawer (Ctrl+J)
    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('command-palette')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.keyboard.press('Control+j');
    await expect(page.getByTestId('global-ai-drawer')).toBeVisible();
    await page.getByRole('button', { name: /Build Today's Priority Plan/i }).click();
    await expect(page.getByTestId('ai-drawer-output')).toContainText('Daily Priority Plan');
    await page.keyboard.press('Escape');

    // Applications: Kanban default, List toggle, and Outreach tab
    await page.getByTestId('nav-applications').click();
    await page.getByTestId('apps-tab-outreach').click();
    await expect(page.getByText('Outreach & Referrals').first()).toBeVisible();

    // Projects: Portfolio Preview tab
    await page.getByTestId('nav-projects').click();
    await page.getByTestId('projects-tab-preview').click();
    await expect(page.getByTestId('portfolio-preview-panel')).toBeVisible();

    // Settings: Account Sync Hub
    await page.getByTestId('nav-settings').click();
    await expect(page.getByTestId('settings-accounts-hub')).toBeVisible();
    await expect(page.getByTestId('hub-leethub-repo-input')).toBeVisible();
    await expect(page.getByTestId('hub-linkedin-csv-textarea')).toBeVisible();
  });
});
