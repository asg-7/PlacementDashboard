import { expect, test } from '@playwright/test';

const PRIMARY_TABS = [
  { id: 'today', hash: '#/today', marker: 'PLACEMENT OS 2027 · COMMAND CENTRE' },
  { id: 'jobs', hash: '#/jobs', marker: 'Jobs Discovery & Manual Capture' },
  { id: 'applications', hash: '#/applications', marker: 'Applications Tracker' },
  { id: 'dsa', hash: '#/dsa', marker: 'DSA Tracker & Pattern Map' },
  { id: 'learning', hash: '#/learning', marker: 'Learning Roadmap & Playlist Progress' },
  { id: 'projects', hash: '#/projects', marker: 'Projects, Portfolio Readiness & Credentials' },
  { id: 'connections', hash: '#/connections', marker: 'Connections & Company ATS Registry' }
];

test.describe('Unit 01 — Shell Navigation, Hash Reload, History & Accessibility', () => {
  test('1. Navigate across all 7 primary routes, refresh each route, and test browser back/forward', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Placement OS 2027', { exact: true })).toBeVisible();

    for (const tab of PRIMARY_TABS) {
      await page.getByTestId(`nav-${tab.id}`).click();
      await expect(page).toHaveURL(new RegExp(`${tab.hash.replace('#', '\\#')}$`));
      await expect(page.getByTestId(`nav-${tab.id}`)).toHaveAttribute('aria-current', 'page');
      await expect(page.getByText(tab.marker).first()).toBeVisible();

      // Reload directly on route and confirm resolution
      await page.reload();
      await expect(page.getByTestId(`nav-${tab.id}`)).toHaveAttribute('aria-current', 'page');
      await expect(page.getByText(tab.marker).first()).toBeVisible();
    }

    // Browser Back/Forward check: currently at #/connections, previous was #/projects
    await page.goBack();
    await expect(page).toHaveURL(/#\/projects$/);
    await expect(page.getByTestId('view-projects-shell')).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(/#\/connections$/);
    await expect(page.getByTestId('view-connections-shell')).toBeVisible();

    // Navigate back to Today
    await page.getByTestId('nav-today').click();
    await expect(page).toHaveURL(/#\/today$/);
  });

  test('2. Keyboard-only navigation across primary nav works with ArrowDown/ArrowRight and Enter', async ({ page }) => {
    await page.goto('/');
    const todayBtn = page.getByTestId('nav-today');
    await todayBtn.focus();
    await expect(todayBtn).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('nav-jobs')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/jobs$/);
    await expect(page.getByText('Jobs Discovery & Manual Capture')).toBeVisible();
  });

  test('3. Narrow mobile viewport (375x812) supports all 7 primary nav items inside mobile drawer without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    await page.getByTestId('mobile-nav-toggle').click();
    for (const tab of PRIMARY_TABS) {
      await expect(page.getByTestId(`nav-${tab.id}`)).toBeVisible();
    }
    await page.keyboard.press('Escape');

    for (const id of ['dsa', 'learning', 'projects', 'connections']) {
      await page.getByTestId('mobile-nav-toggle').click();
      await page.getByTestId(`nav-${id}`).click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow).toBe(false);
    }
  });
});
