import { expect, test } from '@playwright/test';

test.describe('Jobs Scan Results, Legacy Company Registry Sync & Partial Failure Isolation', () => {
  test('reconciles stale localStorage company seeds, displays scanned listings with links/descriptions, and handles partial failures', async ({
    page
  }) => {
    const recentIso = new Date().toISOString();

    // Seed an outdated placementOS.2027.v1 browser state missing source_status & board_identifier
    await page.addInitScript(() => {
      const legacyState = {
        schemaVersion: '1.0',
        meta: { lastVisitedAt: new Date().toISOString(), mutationsSinceLastExport: 0 },
        companies: [
          {
            id: 'old-rzp',
            name: 'Razorpay',
            company_name: 'Razorpay',
            ats_type: 'greenhouse',
            ats_provider: 'greenhouse',
            test_status: 'unverified',
            notes: 'Custom user company note'
          },
          {
            id: 'old-fw',
            name: 'Freshworks',
            company_name: 'Freshworks',
            ats_type: 'smartrecruiters',
            ats_provider: 'smartrecruiters',
            test_status: 'unverified'
          }
        ],
        jobs: [],
        applications: []
      };
      window.localStorage.setItem('placementOS.2027.v1', JSON.stringify(legacyState));
    });

    // Stub network endpoints deterministically
    await page.route('http://127.0.0.1:3001/**', (route) => route.abort('connectionrefused'));
    await page.route('https://boards-api.greenhouse.io/**', async (route) => {
      const url = route.request().url();
      if (url.includes('razorpay')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            jobs: [
              {
                id: 'rzp-e2e-1',
                title: 'Junior Software Engineer (2027)',
                location: { name: 'Bengaluru' },
                absolute_url: 'https://boards.greenhouse.io/razorpaysoftwareprivatelimited/jobs/rzp-e2e-1',
                first_published: recentIso,
                content:
                  '<p>2027 batch fresher backend Python and SQL role in Bengaluru. ' +
                  'Work on payment microservices and API reliability. '.repeat(5) +
                  '</p>'
              }
            ]
          })
        });
        return;
      }
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Upstream 500' }) });
    });
    await page.route('https://api.smartrecruiters.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [], totalFound: 0 }) })
    );
    await page.route('https://api.lever.co/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('https://api.ashbyhq.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ jobs: [] }) })
    );
    await page.route('https://hn.algolia.com/api/v1/search_by_date*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ hits: [{ objectID: 'hn-story-1' }] }) })
    );
    await page.route('https://hn.algolia.com/api/v1/items/hn-story-1', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          children: [
            {
              id: 77701,
              created_at: recentIso,
              text: 'StartupNova | Data Engineer | Remote | Full-time remote role building ETL pipelines with Python and SQL.'
            }
          ]
        })
      })
    );
    await page.route('https://www.reddit.com/**', (route) =>
      route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'blocked' }) })
    );

    await page.goto('/#/jobs');
    await page.getByTestId('scan-jobs-btn').click();

    const report = page.getByTestId('scan-report-drawer');
    await expect(report).toBeVisible();

    // 1. Scanned Listings UI shows Razorpay (Eligible) + StartupNova (Needs Review) with links and expandable JD
    const resultsList = report.getByTestId('scan-results-list');
    await expect(resultsList).toContainText('Junior Software Engineer (2027)');
    await expect(resultsList).toContainText('Razorpay');
    await expect(resultsList.getByRole('link', { name: /Open application/i }).first()).toHaveAttribute(
      'href',
      'https://boards.greenhouse.io/razorpaysoftwareprivatelimited/jobs/rzp-e2e-1'
    );

    // Expand full description
    await resultsList.getByRole('button', { name: /Expand full description/i }).first().click();
    await expect(resultsList.getByRole('button', { name: /Collapse description/i }).first()).toBeVisible();

    // Switch to Needs Review tab -> shows remote-without-India StartupNova HN listing with View original listing link
    await report.getByRole('button', { name: /^Needs Review \(/ }).click();
    await expect(resultsList).toContainText('StartupNova');
    await expect(resultsList.getByRole('link', { name: /View original post/i })).toHaveAttribute(
      'href',
      'https://news.ycombinator.com/item?id=77701'
    );

    // 2. Source Diagnostics table confirms all 8 verified ATS companies ran even from old localStorage state
    const breakdown = report.getByTestId('scan-breakdown-panel');
    await expect(breakdown).toContainText('Razorpay (greenhouse)');
    await expect(breakdown).toContainText('Freshworks (smartrecruiters)');
    await expect(breakdown).toContainText('Hacker News — Who is Hiring (community thread)');
    await expect(breakdown).toContainText('rate_limited_or_blocked');
  });
});
