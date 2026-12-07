import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createJob, createJobSource, inferJobProvider } from '../../src/domain/canonicalModel';
import { runCompanyDiscoveryBatch } from '../../src/domain/atsAdapters';
import { reconcileCompanyRegistry } from '../../src/domain/companyRegistry';
import { classifyExperienceBand } from '../../src/domain/jobClassifier';
import { deduplicateJobsCanonical, findDuplicateMatch } from '../../src/domain/jobDeduplication';
import { mergeFeedSnapshotIntoState } from '../../src/domain/jobRefresh';
import { buildSocialLeadsQueue, buildTop10JobsToday, scoreJobForShortlist } from '../../src/domain/jobScoring';
import { migrateStateToLatest } from '../../src/domain/migrations';
import { runDeployedScan, runLocalBridgeScan } from '../../src/services/localAiBridge';
import scanJobsHandler from '../../api/scan-jobs.js';
import {
  DEFAULT_X_SAVED_SEARCHES,
  SOURCE_CAPABILITY_MANIFEST,
  buildXSearchUrl,
  discoverAllPermittedSources
} from '../../src/integrations/sources/discoverAllSources';
import { parseJobAlertEmailText } from '../../src/integrations/sources/emailAlerts';
import {
  classifyRedditLead,
  fetchRedditCommunities,
  fetchRedditJobs
} from '../../src/integrations/sources/reddit';
import {
  buildLinkedInContactsPreview,
  findLinkedInHeaderRowIndex,
  inferLinkedInColumnMapping,
  parseCsvMatrix
} from '../../src/utils/csv';
import { createInitialState } from '../../src/utils/storage';
import { verifyRequiredDependencies, runFetchJobs } from '../../scripts/fetch-jobs.mjs';
import JobsView from '../../src/views/mvp/JobsView';
import OutreachView from '../../src/views/mvp/OutreachView';

describe('CI Workflow Repair & Preflight Check (§16 & §17)', () => {
  it('configures Node 24, actions/checkout@v5, actions/setup-node@v6, and npm ci before fetch-jobs.mjs', () => {
    const fetchYml = fs.readFileSync(path.join(process.cwd(), '.github/workflows/fetch-jobs.yml'), 'utf8');
    expect(fetchYml).toContain('actions/checkout@v5');
    expect(fetchYml).toContain('actions/setup-node@v6');
    expect(fetchYml).toContain('node-version: 24');
    expect(fetchYml).toContain('npm ci');
    expect(fetchYml.indexOf('npm ci')).toBeLessThan(fetchYml.indexOf('node scripts/fetch-jobs.mjs'));

    const ciYml = fs.readFileSync(path.join(process.cwd(), '.github/workflows/ci.yml'), 'utf8');
    expect(ciYml).toContain('actions/checkout@v5');
    expect(ciYml).toContain('actions/setup-node@v6');
    expect(ciYml).toContain('node-version: 24');
    expect(ciYml).toContain('npm ci');
  });

  it('fails loudly in preflight check when lz-string dependency is missing', async () => {
    await expect(
      verifyRequiredDependencies(async () => {
        const err = new Error("Cannot find package 'lz-string'");
        err.code = 'ERR_MODULE_NOT_FOUND';
        throw err;
      })
    ).rejects.toThrow('Dependencies are not installed. Run npm ci before running the ATS feed fetch.');
  });

  it('runFetchJobs isolates Reddit failures and never treats Reddit-only results as full ATS success', async () => {
    const mockFetch = vi.fn(async (url) => {
      if (url.includes('greenhouse.io')) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              jobs: [
                {
                  id: 'gh-1',
                  title: 'Backend Engineer',
                  location: { name: 'Bengaluru' },
                  absolute_url: 'https://boards.greenhouse.io/razorpay/jobs/1',
                  content: '<p>2027 batch Python</p>'
                }
              ]
            })
        };
      }
      if (url.includes('r/FresherTechJobsIndia')) {
        return { ok: false, status: 403, json: async () => ({}) };
      }
      if (url.includes('r/developersIndia')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              children: [
                {
                  data: {
                    id: 'rd99',
                    title: '[Hiring] Junior Analyst at Acme Corp - Bengaluru',
                    selftext: '0-1 years Python SQL',
                    permalink: '/r/developersIndia/comments/rd99/hiring/',
                    author: 'acme_hr',
                    created_utc: 1796515200
                  }
                }
              ]
            }
          })
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    });

    const out = await runFetchJobs({
      includeReddit: true,
      redditSubreddits: ['developersIndia', 'FresherTechJobsIndia'],
      companies: [
        {
          company_name: 'Razorpay',
          ats_provider: 'greenhouse',
          board_identifier: 'razorpay',
          source_status: 'verified_active'
        }
      ],
      fetchImpl: mockFetch,
      writeFiles: false,
      delayMs: 0,
      nowIso: '2026-12-07T01:30:00.000Z'
    });

    expect(out.feedOut.jobs.some((j) => j.company === 'Razorpay')).toBe(true);
    expect(out.feedOut.jobs.some((j) => j.provider === 'reddit' || j.sources?.some((s) => s.provider === 'reddit'))).toBe(true);
    const blockedSub = out.healthOut.sources.find((s) => s.sourceName === 'Reddit (r/FresherTechJobsIndia)');
    // GitHub Actions classifies HTTP 403/429 as runner_blocked to distinguish
    // CI egress/rate limits from ordinary source errors. Local runs retain "error".
    expect(blockedSub.status).toBe(process.env.GITHUB_ACTIONS === 'true' ? 'runner_blocked' : 'error');
    expect(blockedSub.sourceCategory).toBe('social_community');
    expect(out.failedOut.failures.some((failure) => failure.sourceName === 'Reddit (r/FresherTechJobsIndia)')).toBe(true);
  });
});

describe('Source Manifest, Provider Inference & Multi-Community Reddit (§2 & §3)', () => {
  it('infers new providers without falsely classifying arbitrary Instagram URLs as DailyFreshJobs', () => {
    expect(inferJobProvider({ sourceUrl: 'https://wellfound.com/jobs/123' })).toBe('wellfound');
    expect(inferJobProvider({ sourceUrl: 'https://angel.co/company/acme/jobs/1' })).toBe('wellfound');
    expect(inferJobProvider({ sourceUrl: 'https://www.instahyre.com/job-123' })).toBe('instahyre');
    expect(inferJobProvider({ sourceUrl: 'https://startuparena.gg/jobs/ai-engineer' })).toBe('startuparena');
    expect(inferJobProvider({ sourceUrl: 'https://www.hirist.tech/j/python-dev' })).toBe('hirist');
    expect(inferJobProvider({ sourceUrl: 'https://x.com/founder/status/12345' })).toBe('x_twitter');
    expect(inferJobProvider({ sourceUrl: 'https://twitter.com/founder/status/12345' })).toBe('x_twitter');
    // Instagram URL alone must NOT become dailyfreshjobs unless explicitly selected
    expect(inferJobProvider({ sourceUrl: 'https://www.instagram.com/reel/abc123/' })).toBe('user_added');
    expect(inferJobProvider({ provider: 'dailyfreshjobs', sourceUrl: 'https://www.instagram.com/reel/abc123/' })).toBe('dailyfreshjobs');
  });

  it('exposes honest capability modes and StartupArena alert detection when URL is present', () => {
    const ids = new Set(SOURCE_CAPABILITY_MANIFEST.map((m) => m.id));
    expect(ids.has('startuparena')).toBe(true);
    expect(ids.has('dailyfreshjobs')).toBe(true);
    expect(ids.has('x_twitter')).toBe(true);
    expect(ids.has('reddit')).toBe(true);

    const parsed = parseJobAlertEmailText(
      'AI Engineer at StartupX - Bengaluru\nhttps://startuparena.gg/jobs/ai-1'
    );
    expect(parsed.ok).toBe(true);
    expect(parsed.jobs[0].sources[0].provider).toBe('startuparena');

    // Verify X search URLs use Latest filter (&f=live)
    for (const sc of DEFAULT_X_SAVED_SEARCHES) {
      expect(buildXSearchUrl(sc.query)).toContain('https://x.com/search?q=');
      expect(buildXSearchUrl(sc.query)).toContain('&f=live');
    }
  });

  it('classifies discussions vs referral offers vs job posts and preserves partial Reddit success on 403/429', async () => {
    expect(classifyRedditLead('Resume review and career advice for 2027 grad?', '').leadKind).toBe('discussion');
    expect(classifyRedditLead('Looking for referral at Razorpay', '').leadKind).toBe('discussion');
    expect(classifyRedditLead('Offering referrals at Groww for SDE-1', 'DM me for referral').leadKind).toBe('referral');
    expect(classifyRedditLead('[Hiring] Backend Engineer at FinTech Co', 'We are hiring 0-1 yrs').leadKind).toBe('job_post');

    const redditFetch = vi.fn(async (url) => {
      if (url.includes('r/FresherTechJobsIndia')) {
        return { ok: false, status: 429, json: async () => ({}) };
      }
      if (url.includes('r/IndiaJobs')) {
        return { ok: false, status: 403, json: async () => ({}) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            children: [
              {
                data: {
                  id: 'disc1',
                  title: 'Should I join a startup as a fresher? Career advice needed',
                  selftext: 'Looking for referral advice',
                  permalink: '/r/developersIndia/comments/disc1/advice/',
                  author: 'student1',
                  created_utc: 1796515200
                }
              },
              {
                data: {
                  id: 'ref1',
                  title: 'Offering referrals at Zeta for 2027 freshers',
                  selftext: 'Happy to refer Python/SQL candidates, DM me for referral.',
                  permalink: '/r/developersIndia/comments/ref1/referral/',
                  author: 'zeta_eng',
                  created_utc: 1796515200
                }
              },
              {
                data: {
                  id: 'job1',
                  title: '[Hiring] Data Analyst (0-1 years) in Bengaluru',
                  selftext: 'We are hiring Python and SQL freshers. Apply on post.',
                  permalink: '/r/developersIndia/comments/job1/hiring/',
                  author: 'hiring_lead',
                  created_utc: 1796515200
                }
              }
            ]
          }
        })
      };
    });

    // Backward-compatible single-subreddit call
    const single = await fetchRedditJobs({ subreddit: 'developersIndia', fetchImpl: redditFetch });
    expect(single.success).toBe(true);
    expect(single.discussionsFilteredCount).toBe(1);
    expect(single.jobs).toHaveLength(2); // ref1 + job1 (discussion excluded)

    const refJob = single.jobs.find((j) => j.externalJobId === 'ref1');
    expect(refJob.leadKind).toBe('referral');
    expect(refJob.verificationLevel).toBe('unverified');

    const leadJob = single.jobs.find((j) => j.externalJobId === 'job1');
    expect(leadJob.company).toBe('Company not identified — verify lead');
    expect(leadJob.employerIdentityStatus).toBe('unconfirmed');
    expect(leadJob.sourceUrl).toBe('https://www.reddit.com/r/developersIndia/comments/job1/hiring/');
    expect(leadJob.officialApplicationUrl).toBe('');
    expect(leadJob.sourceAuthor).toBe('u/hiring_lead');

    // Multi-community wrapper isolates 403/429
    const multi = await fetchRedditCommunities({
      subreddits: ['developersIndia', 'FresherTechJobsIndia', 'IndiaJobs'],
      concurrency: 3,
      fetchImpl: redditFetch
    });
    expect(multi.jobs).toHaveLength(2);
    expect(multi.sourceReports).toHaveLength(3);
    expect(multi.sourceReports.find((r) => r.subreddit === 'r/FresherTechJobsIndia').operationalStatus).toBe('rate_limited_or_blocked');
    expect(multi.sourceReports.find((r) => r.subreddit === 'r/IndiaJobs').operationalStatus).toBe('rate_limited_or_blocked');
    expect(multi.sourceReports.find((r) => r.subreddit === 'r/developersIndia').operationalStatus).toBe('healthy');

    // discoverAllPermittedSources reports honest manual/saved-search statuses
    const disc = await discoverAllPermittedSources({
      companies: [],
      includeAts: false,
      includeYc: false,
      includeReddit: true,
      subreddits: ['developersIndia'],
      fetchImpl: redditFetch
    });
    expect(disc.sourceReports.find((r) => r.sourceId === 'x_twitter').operationalStatus).toBe('saved_search_manual');
    expect(disc.sourceReports.find((r) => r.sourceId === 'dailyfreshjobs').operationalStatus).toBe('manual_or_url_capture');
  });
});

describe('Canonical Merge, Dedup, Experience Band & Top 10 Social Lead Guard (§6.4, §8, §13)', () => {
  it('links social source onto existing ATS job while preferring ATS URL, and never merges unrelated unknown-company Reddit posts', () => {
    const atsJob = createJob({
      company: 'Razorpay',
      title: 'Associate Data Analyst',
      location: 'Bengaluru',
      sourceType: 'api_fed',
      atsProvider: 'greenhouse',
      requisitionId: 'RZP-10',
      officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/10',
      verificationLevel: 'auto_verified'
    });
    const socialCopy = createJob({
      company: 'Razorpay',
      title: 'Associate Data Analyst',
      location: 'Bengaluru',
      provider: 'x_twitter',
      sourceType: 'manual_only',
      sourceUrl: 'https://x.com/recruiter/status/999',
      officialApplicationUrl: '',
      leadKind: 'job_post'
    });

    const match = findDuplicateMatch(socialCopy, [atsJob]);
    expect(match.tier).toBe(4);
    const merged = deduplicateJobsCanonical([atsJob, socialCopy]);
    expect(merged.jobs).toHaveLength(1);
    expect(merged.jobs[0].sources).toHaveLength(2);
    expect(merged.jobs[0].officialApplicationUrl).toBe('https://boards.greenhouse.io/razorpay/jobs/10');

    // Two unrelated Reddit posts with unidentified company must NOT merge
    const reddit1 = createJob({
      id: 'reddit-p1',
      company: 'Company not identified — verify lead',
      employerIdentityStatus: 'unconfirmed',
      title: 'Hiring Python Developer',
      location: 'Bengaluru',
      provider: 'reddit',
      externalJobId: 'p1',
      sourceUrl: 'https://www.reddit.com/r/IndiaJobs/comments/p1/hiring/',
      officialApplicationUrl: '',
      jobDescription: 'Looking for Python SQL developer in Bengaluru for our analytics team immediately.'
    });
    const reddit2 = createJob({
      id: 'reddit-p2',
      company: 'Company not identified — verify lead',
      employerIdentityStatus: 'unconfirmed',
      title: 'Hiring Python Developer',
      location: 'Bengaluru',
      provider: 'reddit',
      externalJobId: 'p2',
      sourceUrl: 'https://www.reddit.com/r/IndiaJobs/comments/p2/hiring/',
      officialApplicationUrl: '',
      jobDescription: 'Looking for Python SQL developer in Bengaluru for our analytics team immediately.'
    });
    const redditDedup = deduplicateJobsCanonical([reddit1, reddit2]);
    expect(redditDedup.jobs).toHaveLength(2);
    expect(redditDedup.duplicatesLinked).toBe(0);

    // State refresh preserves applied/notes
    const state = createInitialState();
    state.jobs = [
      createJob({
        canonical_job_id: 'job-src-greenhouse-10',
        company: 'Razorpay',
        title: 'Associate Data Analyst',
        location: 'Bengaluru',
        sourceType: 'api_fed',
        sourceIdentifier: 'greenhouse:10',
        officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/10',
        applicationStatus: 'Applied',
        notes: 'Keep my notes'
      })
    ];
    const refRes = mergeFeedSnapshotIntoState(state, { jobs: [socialCopy] });
    expect(refRes.nextState.jobs[0].applicationStatus).toBe('Applied');
    expect(refRes.nextState.jobs[0].notes).toBe('Keep my notes');
  });

  it('classifies experience bands strictly without treating Entry Level or blank wording as fresher', () => {
    expect(classifyExperienceBand({ title: 'SDE', description: 'Entry Level software role' }).band).toBe('unknown');
    expect(classifyExperienceBand({ title: 'SDE', description: '' }).band).toBe('unknown');
    expect(classifyExperienceBand({ requiredExperience: '0-1 years' }).band).toBe('0_1');
    expect(classifyExperienceBand({ requiredExperience: '0-2 years' }).band).toBe('0_2');
    expect(classifyExperienceBand({ requiredExperience: '1-2 years' }).band).toBe('1_2');
    expect(classifyExperienceBand({ description: 'Freshers / 2027 batch welcome' }).band).toBe('fresher');
    expect(classifyExperienceBand({ description: 'Requires 4+ years experience' }).band).toBe('3_plus');
  });

  it('prevents social leads from getting verified ATS source quality or entering Top 10 until verified', () => {
    const socialLead = createJob({
      company: 'Acme Startup',
      title: 'Data Analyst',
      location: 'Bengaluru',
      provider: 'reddit',
      sourceType: 'manual_only',
      leadKind: 'job_post',
      employerIdentityStatus: 'confirmed',
      eligibilityResult: 'eligible',
      verificationLevel: 'auto_verified' // even if mistakenly set, social without ATS source must not score 5
    });

    const scored = scoreJobForShortlist(socialLead);
    expect(scored.breakdown.find((b) => b.dimension === 'Source Quality').points).toBe(0);
    expect(scored.eligibleForTop10).toBe(false);

    const verifiedSocial = createJob({
      ...socialLead,
      id: 'social-verified-1',
      canonical_job_id: 'social-verified-1',
      verificationLevel: 'manually_confirmed',
      leadReviewStatus: 'reviewed',
      officialApplicationUrl: 'https://acme.example/apply'
    });
    const top10 = buildTop10JobsToday([socialLead, verifiedSocial]);
    expect(top10.items).toHaveLength(1);
    expect(top10.items[0].canonicalJobId).toBe('social-verified-1');

    const queue = buildSocialLeadsQueue([socialLead, verifiedSocial]);
    expect(queue).toHaveLength(2);
  });
});

describe('JobsView Filters & Outreach CSV / Job Linking UI (§6 & §9)', () => {
  it('filters by multi-source provenance, posting age, numeric salary + undisclosed toggle, and resets cleanly', () => {
    const state = createInitialState();
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * 86400000).toISOString().slice(0, 10);
    const twentyDaysAgo = new Date(now.getTime() - 20 * 86400000).toISOString().slice(0, 10);

    state.jobs = [
      createJob({
        id: 'j-ats-1',
        company: 'FinTech Alpha',
        title: 'Data Analyst',
        location: 'Bengaluru',
        workMode: 'hybrid',
        sourceType: 'api_fed',
        atsProvider: 'greenhouse',
        postingDate: twoDaysAgo,
        discoveredDate: twentyDaysAgo,
        salaryStatus: 'employer-provided',
        disclosedSalaryRange: '₹9 LPA',
        skills: ['Python', 'SQL'],
        sources: [
          createJobSource({ canonical_job_id: 'j-ats-1', provider: 'greenhouse', sourceType: 'ats_public', sourceUrl: 'https://boards.greenhouse.io/ft/1' }),
          createJobSource({ canonical_job_id: 'j-ats-1', provider: 'wellfound', sourceType: 'manual_only', sourceUrl: 'https://wellfound.com/jobs/1' })
        ]
      }),
      createJob({
        id: 'j-undisclosed-1',
        company: 'Cloud Beta',
        title: 'Backend Developer',
        location: 'Hyderabad',
        workMode: 'remote',
        provider: 'reddit',
        sourceAuthor: 'u/cloud_hr',
        subreddit: 'r/IndiaJobs',
        postingDate: twentyDaysAgo,
        discoveredDate: now.toISOString(),
        salaryStatus: 'undisclosed',
        disclosedSalaryRange: '',
        requiredExperience: '0-1 years'
      })
    ];

    render(
      <JobsView
        state={state}
        mutateState={vi.fn()}
        addToast={vi.fn()}
        onNavigate={vi.fn()}
      />
    );

    // Source filter matches second linked source (wellfound)
    fireEvent.change(screen.getByLabelText('Filter by Source'), { target: { value: 'wellfound' } });
    expect(screen.getByTestId('job-card-j-ats-1')).toBeInTheDocument();
    expect(screen.queryByTestId('job-card-j-undisclosed-1')).not.toBeInTheDocument();

    // Clear filters brings both back
    fireEvent.click(screen.getByTestId('clear-filters-btn'));
    expect(screen.getByTestId('job-card-j-undisclosed-1')).toBeInTheDocument();

    // Open More Filters -> test numeric Min LPA with undisclosed toggle ON vs OFF
    fireEvent.click(screen.getByTestId('toggle-more-filters-btn'));
    fireEvent.change(screen.getByLabelText('Minimum Salary LPA'), { target: { value: '7' } });
    // Undisclosed toggle is ON by default -> Cloud Beta remains visible!
    expect(screen.getByTestId('job-card-j-ats-1')).toBeInTheDocument();
    expect(screen.getByTestId('job-card-j-undisclosed-1')).toBeInTheDocument();

    // Turn off include undisclosed -> Cloud Beta is excluded
    fireEvent.click(screen.getByLabelText('Include undisclosed salary'));
    expect(screen.queryByTestId('job-card-j-undisclosed-1')).not.toBeInTheDocument();

    // Turn back on and test posting age (7 days) uses postingDate (2d vs 20d) rather than discoveredDate
    fireEvent.click(screen.getByLabelText('Include undisclosed salary'));
    fireEvent.change(screen.getByLabelText('Filter by Posting Age'), { target: { value: '7' } });
    expect(screen.getByTestId('job-card-j-ats-1')).toBeInTheDocument();
    expect(screen.queryByTestId('job-card-j-undisclosed-1')).not.toBeInTheDocument();

    // Clear and search by sourceAuthor
    fireEvent.click(screen.getByTestId('clear-filters-btn'));
    fireEvent.change(screen.getByTestId('jobs-search-input'), { target: { value: 'cloud_hr' } });
    expect(screen.getByTestId('job-card-j-undisclosed-1')).toBeInTheDocument();
    expect(screen.queryByTestId('job-card-j-ats-1')).not.toBeInTheDocument();
  });

  it('previews LinkedIn CSV with preamble lines, deduplicates by URL without overwriting existing stages, and renders job-linked contacts', () => {
    const csv = [
      'Notes: Exported from LinkedIn',
      'First Name,Last Name,URL,Company,Position,Connected On',
      'Riya,Sharma,https://www.linkedin.com/in/riyasharma/,Razorpay,Data Analyst,01 Dec 2026',
      'Arjun,Mehta,https://www.linkedin.com/in/arjunmehta,Razorpay,Backend Engineer,02 Dec 2026',
      'Riya,Sharma,https://linkedin.com/in/different-url,Razorpay,Senior Analyst,03 Dec 2026'
    ].join('\n');

    const matrix = parseCsvMatrix(csv);
    const headerIdx = findLinkedInHeaderRowIndex(matrix);
    expect(headerIdx).toBe(1);
    const mapping = inferLinkedInColumnMapping(matrix[headerIdx]);
    const existing = [
      {
        id: 'out-1',
        name: 'Riya Sharma',
        company: 'Razorpay',
        linkedinUrl: 'https://linkedin.com/in/riyasharma',
        stage: 'Referral Requested',
        notes: 'Already messaged'
      }
    ];
    const preview = buildLinkedInContactsPreview(matrix, mapping, existing, headerIdx);
    expect(preview.duplicateCount).toBe(1); // Riya URL matched existing
    expect(preview.newCount).toBe(1); // Arjun is new
    expect(preview.reviewCount).toBe(1); // Second Riya matched Name+Company for review, not silent merge

    let state = createInitialState();
    state.jobs = [
      createJob({
        id: 'job-rzp-1',
        canonical_job_id: 'job-rzp-1',
        company: 'Razorpay',
        title: 'Associate Data Analyst'
      })
    ];
    state.outreach = [
      {
        id: 'out-legacy',
        name: 'Legacy Contact',
        company: 'Groww',
        contactType: 'Employee',
        stage: 'Connected'
      },
      {
        id: 'out-linked',
        name: 'Riya Sharma',
        company: 'Razorpay',
        contactType: 'KIIT alumni',
        stage: 'Referral Requested',
        canonicalJobId: 'job-rzp-1',
        notes: 'Do not overwrite'
      }
    ];

    const onNavigate = vi.fn();
    render(
      <OutreachView
        state={state}
        mutateState={(fn) => {
          const clone = JSON.parse(JSON.stringify(state));
          fn(clone);
          state = clone;
        }}
        addToast={vi.fn()}
        downloadTextFile={vi.fn()}
        onNavigate={onNavigate}
      />
    );

    // Legacy contact without jobId renders fine
    expect(screen.getByTestId('outreach-item-out-legacy')).toBeInTheDocument();
    // Linked contact exposes Open Linked Job ->
    fireEvent.click(screen.getByTestId('open-linked-job-out-linked'));
    expect(onNavigate).toHaveBeenCalledWith('jobs', { jobId: 'job-rzp-1' });

    // Open LinkedIn CSV panel and paste CSV -> confirm import preserves out-linked stage/notes
    fireEvent.click(screen.getByTestId('toggle-linkedin-csv-btn'));
    fireEvent.change(screen.getByTestId('linkedin-csv-textarea'), { target: { value: csv } });
    const previewEl = screen.getByTestId('linkedin-csv-preview');
    expect(within(previewEl).getByText(/Duplicate URLs skipped:/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('confirm-linkedin-csv-import-btn'));

    const existingRiya = state.outreach.find((c) => c.id === 'out-linked');
    expect(existingRiya.stage).toBe('Referral Requested');
    expect(existingRiya.notes).toBe('Do not overwrite');
    expect(state.outreach.some((c) => c.name === 'Arjun Mehta' && c.company === 'Razorpay')).toBe(true);
  });
});

describe('Feed Freshness Cutoff & Scan Report Transparency', () => {
  it('drops stale postings (>maxPostingAgeDays) in runFetchJobs and records feedSummary counts', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          jobs: [
            {
              id: 'fresh-1',
              title: 'Associate Data Analyst',
              location: { name: 'Bengaluru' },
              absolute_url: 'https://boards.greenhouse.io/razorpay/jobs/101',
              first_published: '2026-12-01T10:00:00Z',
              updated_at: '2026-12-06T10:00:00Z',
              content: '<p>2027 batch freshers 0-1 years Python SQL</p>'
            },
            {
              id: 'edited-old-1',
              title: 'Operations Coordinator',
              location: { name: 'Bengaluru' },
              absolute_url: 'https://boards.greenhouse.io/razorpay/jobs/104',
              first_published: '2024-03-01T10:00:00Z',
              updated_at: '2026-12-05T10:00:00Z',
              content: '<p>Python SQL analytics</p>'
            },
            {
              id: 'fallback-updated-1',
              title: 'Backend Developer',
              location: { name: 'Bengaluru' },
              absolute_url: 'https://boards.greenhouse.io/razorpay/jobs/105',
              updated_at: '2026-12-03T10:00:00Z',
              content: '<p>Node.js SQL</p>'
            },
            {
              id: 'senior-1',
              title: 'Senior Engineering Manager',
              location: { name: 'Bengaluru' },
              absolute_url: 'https://boards.greenhouse.io/razorpay/jobs/102',
              updated_at: '2026-12-02T10:00:00Z',
              content: '<p>8+ years experience</p>'
            },
            {
              id: 'stale-1',
              title: 'Backend Engineer',
              location: { name: 'Bengaluru' },
              absolute_url: 'https://boards.greenhouse.io/razorpay/jobs/103',
              updated_at: '2024-01-15T10:00:00Z',
              content: '<p>Python SQL</p>'
            }
          ]
        })
    }));

    const out = await runFetchJobs({
      includeReddit: false,
      companies: [
        {
          company_name: 'Razorpay',
          ats_provider: 'greenhouse',
          board_identifier: 'razorpay',
          source_status: 'verified_active'
        }
      ],
      fetchImpl: mockFetch,
      writeFiles: false,
      delayMs: 0,
      nowIso: '2026-12-07T01:30:00.000Z',
      maxPostingAgeDays: 60
    });

    expect(out.feedOut.jobs.some((j) => j.externalJobId === 'fresh-1')).toBe(true);
    // first_published (2024) must override recent updated_at (2026) and be dropped as stale
    expect(out.feedOut.jobs.some((j) => j.externalJobId === 'edited-old-1')).toBe(false);
    expect(out.feedOut.jobs.some((j) => j.externalJobId === 'stale-1')).toBe(false);

    const freshItem = out.feedOut.jobs.find((j) => j.externalJobId === 'fresh-1');
    expect(freshItem.postingDate).toBe('2026-12-01');
    expect(freshItem.postingDateReliability).toBe('publish_date');
    expect(freshItem.roleFamily).toBe('Data/AI');
    expect(freshItem.experienceBand).toBe('0_1');
    expect(freshItem.seniority).toBe('entry_level');

    const fallbackItem = out.feedOut.jobs.find((j) => j.externalJobId === 'fallback-updated-1');
    expect(fallbackItem.postingDate).toBe('2026-12-03');
    expect(fallbackItem.postingDateReliability).toBe('updated_at_fallback');

    const seniorItem = out.feedOut.jobs.find((j) => j.externalJobId === 'senior-1');
    expect(seniorItem.seniority).toBe('senior');
    expect(out.feedOut.feedSummary).toMatchObject({
      maxPostingAgeDays: 60,
      totalPublished: 3,
      fresherEligibleCount: 1,
      needsReviewCount: 1,
      staleExcludedCount: 2,
      seniorExcludedCount: 1
    });
  });

  it('excludes stale (>60d) non-saved listings from primaryJobs while keeping undated and saved/applied roles visible', async () => {
    const state = createInitialState();
    const now = new Date();
    const recentIso = new Date(now.getTime() - 3 * 86400000).toISOString().slice(0, 10);
    const staleIso = '2024-02-10';

    state.jobs = [
      createJob({
        id: 'j-fresh-primary',
        company: 'CloudSEK',
        title: 'Associate Backend Engineer',
        location: 'Bengaluru',
        employmentType: 'full_time',
        postingDate: recentIso,
        eligibilityResult: 'eligible'
      }),
      createJob({
        id: 'j-undated-primary',
        company: 'Zeta',
        title: 'Data Platform Analyst',
        location: 'Bengaluru',
        employmentType: 'full_time',
        postingDate: '',
        eligibilityResult: 'unclear'
      }),
      createJob({
        id: 'j-applied-stale',
        company: 'Razorpay',
        title: 'Applied Legacy Analyst',
        location: 'Bengaluru',
        employmentType: 'full_time',
        postingDate: staleIso,
        applicationStatus: 'Applied',
        saved: true,
        eligibilityResult: 'unclear'
      }),
      createJob({
        id: 'j-stale-old',
        company: 'Meesho',
        title: 'Legacy Data Analyst',
        location: 'Bengaluru',
        employmentType: 'full_time',
        postingDate: staleIso,
        eligibilityResult: 'unclear'
      })
    ];
    state.companies = [];

    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('127.0.0.1:3001')) {
        throw new Error('bridge offline');
      }
      if (String(url).includes('hn.algolia.com')) {
        return { ok: true, status: 200, json: async () => ({ hits: [] }) };
      }
      if (String(url).includes('reddit.com')) {
        return { ok: false, status: 403, json: async () => ({}) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });

    try {
      render(
        <JobsView
          state={state}
          mutateState={(fn) => fn(state)}
          addToast={vi.fn()}
          onNavigate={vi.fn()}
        />
      );

      // Fresh, undated (with label), and applied-stale roles stay in primary list; unapplied stale >60d listing isolated in stale drawer
      expect(screen.getAllByText('Associate Backend Engineer').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Data Platform Analyst').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Posting date missing').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Applied Legacy Analyst').length).toBeGreaterThan(0);
      expect(screen.queryByText('Legacy Data Analyst')).not.toBeInTheDocument();

      const staleDrawer = screen.getByTestId('stale-jobs-drawer');
      expect(staleDrawer).toBeInTheDocument();
      fireEvent.click(within(staleDrawer).getByRole('button', { name: /Show Stale Postings Excluded/i }));
      expect(screen.getByText('Legacy Data Analyst')).toBeInTheDocument();

      // Trigger Scan for Jobs -> expandable source breakdown renders honest counts + Live API vs Manual Only vs Saved Search
      fireEvent.click(screen.getByRole('button', { name: /Scan for Jobs/i }));
      const reportDrawer = await screen.findByTestId('scan-report-drawer');
      expect(reportDrawer).toHaveTextContent(/Confirmed fresher-eligible:/i);
      expect(reportDrawer).toHaveTextContent(/Unclear \/ needs review:/i);
      const breakdown = within(reportDrawer).getByTestId('scan-breakdown-panel');
      expect(within(breakdown).getByText('Requested')).toBeInTheDocument();
      expect(within(breakdown).getByText('Duplicates')).toBeInTheDocument();
      expect(within(breakdown).getByText('Excluded / error reasons')).toBeInTheDocument();
      expect(within(breakdown).getByText('Wellfound')).toBeInTheDocument();
      expect(within(breakdown).getAllByText('Manual Only').length).toBeGreaterThan(0);
      expect(within(breakdown).getByText('Saved Search')).toBeInTheDocument();

      // Collapse and re-expand toggle works
      fireEvent.click(within(reportDrawer).getByTestId('toggle-scan-breakdown-btn'));
      expect(within(reportDrawer).queryByTestId('scan-breakdown-panel')).not.toBeInTheDocument();
      fireEvent.click(within(reportDrawer).getByTestId('toggle-scan-breakdown-btn'));
      expect(within(reportDrawer).getByTestId('scan-breakdown-panel')).toBeInTheDocument();
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('preserves last-known-good postings on transient ATS failure without stale-wiping them', async () => {
    const failingFetch = vi.fn(async () => ({
      ok: false,
      status: 503,
      text: async () => 'Service Unavailable'
    }));

    const out = await runFetchJobs({
      includeReddit: false,
      companies: [
        {
          company_name: 'CloudSEK',
          ats_provider: 'greenhouse',
          board_identifier: 'cloudsek',
          source_status: 'verified_active'
        }
      ],
      fetchImpl: failingFetch,
      writeFiles: false,
      delayMs: 0,
      nowIso: '2028-01-15T01:30:00.000Z',
      maxPostingAgeDays: 60
    });

    const cloudsekHealth = out.healthOut.sources.find((s) => s.sourceName === 'CloudSEK');
    expect(cloudsekHealth.status).not.toBe('healthy');
    expect(cloudsekHealth.filterReasons.retainedOnFailure).toBeGreaterThan(0);
    expect(out.feedOut.jobs.some((j) => j.company === 'CloudSEK')).toBe(true);
  });
});

describe('Company Registry Reconciliation, Bounded Concurrency & Vercel /api/scan-jobs', () => {
  it('reconciles legacy localStorage company records against verified seeds without duplicating or dropping overrides', () => {
    const legacy = [
      {
        id: 'custom-rzp-id',
        company_name: 'Razorpay',
        ats_provider: 'greenhouse',
        board_identifier: 'razorpaysoftwareprivatelimited',
        test_status: 'unverified',
        notes: 'Keep my custom note',
        cities: ['Bengaluru', 'Remote']
      },
      {
        id: 'custom-user-co',
        company_name: 'My Custom Startup',
        ats_provider: 'unknown',
        source_status: 'manual_only',
        notes: 'Added manually'
      },
      {
        id: 'override-groww',
        company_name: 'Groww',
        ats_provider: 'greenhouse',
        board_identifier: 'groww',
        source_status: 'manual_only',
        userStatusOverride: true
      }
    ];

    const merged = reconcileCompanyRegistry(legacy);
    const rzp = merged.filter((c) => c.company_name === 'Razorpay');
    expect(rzp).toHaveLength(1);
    expect(rzp[0].id).toBe('custom-rzp-id');
    expect(rzp[0].source_status).toBe('verified_active');
    expect(rzp[0].notes).toBe('Keep my custom note');
    expect(rzp[0].cities).toEqual(['Bengaluru', 'Remote']);

    const groww = merged.find((c) => c.company_name === 'Groww');
    expect(groww.source_status).toBe('manual_only');

    expect(merged.some((c) => c.company_name === 'My Custom Startup')).toBe(true);
    const verifiedAfterSync = merged.filter((c) => c.source_status === 'verified_active');
    expect(verifiedAfterSync.length).toBeGreaterThanOrEqual(7); // 8 seeds minus 1 explicit override

    // Verify migrateStateToLatest preserves placementOS structure & reconciles companies idempotently
    const initial = createInitialState();
    const migrated = migrateStateToLatest(
      { ...initial, companies: legacy },
      createInitialState
    );
    expect(migrated.ok).toBe(true);
    expect(migrated.state.companies.find((c) => c.company_name === 'Razorpay').source_status).toBe('verified_active');
  });

  it('executes ATS company batch with bounded concurrency and isolates single-company failures', async () => {
    const batch = await runCompanyDiscoveryBatch(
      [
        { company_name: 'BrokenCo', ats_provider: 'greenhouse', board_identifier: 'broken', source_status: 'verified_active' },
        { company_name: 'HealthyCo', ats_provider: 'greenhouse', board_identifier: 'healthy', source_status: 'verified_active' }
      ],
      {
        concurrency: 2,
        fetchImpl: async (url) => {
          if (String(url).includes('/broken/')) return { ok: false, status: 500, text: async () => 'fail' };
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                jobs: [
                  {
                    id: 'ok-1',
                    title: 'Junior Data Analyst',
                    location: { name: 'Bengaluru' },
                    absolute_url: 'https://boards.greenhouse.io/healthy/jobs/1',
                    first_published: '2026-12-06T00:00:00Z',
                    content: '<p>2027 batch Python SQL</p>'
                  }
                ]
              })
          };
        }
      }
    );

    expect(batch.results).toHaveLength(2);
    expect(batch.results[0].ok).toBe(false);
    expect(batch.results[1].ok).toBe(true);
    expect(batch.jobs).toHaveLength(1);
  });

  it('validates requests and returns real discovered jobs + source reports from /api/scan-jobs handler', async () => {
    const createMockRes = () => {
      const out = { statusCode: 200, body: null };
      out.status = (code) => {
        out.statusCode = code;
        return out;
      };
      out.json = (payload) => {
        out.body = payload;
        return out;
      };
      return out;
    };

    // Method check
    const getRes = createMockRes();
    await scanJobsHandler({ method: 'GET' }, getRes);
    expect(getRes.statusCode).toBe(405);

    // Reject arbitrary external URLs
    const badRes = createMockRes();
    await scanJobsHandler({ method: 'POST', body: { targetUrl: 'https://evil.example/steal' } }, badRes);
    expect(badRes.statusCode).toBe(400);

    // Valid POST scan returns real jobs & per-source diagnostics without crashing on Reddit 403
    const okRes = createMockRes();
    await scanJobsHandler(
      {
        method: 'POST',
        body: { includeAts: true, includeYc: true, includeReddit: true, subreddits: ['developersIndia', 'not_allowed_sub'] }
      },
      okRes,
      {
        companies: [
          { company_name: 'Razorpay', ats_provider: 'greenhouse', board_identifier: 'razorpay', source_status: 'verified_active' }
        ],
        fetchImpl: async (url) => {
          if (String(url).includes('greenhouse.io')) {
            return {
              ok: true,
              status: 200,
              text: async () =>
                JSON.stringify({
                  jobs: [
                    {
                      id: 'rzp-99',
                      title: 'Associate Software Engineer',
                      location: { name: 'Bengaluru' },
                      absolute_url: 'https://boards.greenhouse.io/razorpay/jobs/99',
                      first_published: '2026-12-06T00:00:00Z',
                      content: '<p>2027 batch freshers Java Python</p>'
                    }
                  ]
                })
            };
          }
          if (String(url).includes('hn.algolia.com')) {
            return { ok: true, status: 200, json: async () => ({ hits: [] }) };
          }
          if (String(url).includes('reddit.com')) {
            return { ok: false, status: 403, json: async () => ({}) };
          }
          return { ok: false, status: 404, text: async () => '' };
        }
      }
    );

    expect(okRes.statusCode).toBe(200);
    expect(okRes.body.ok).toBe(true);
    expect(okRes.body.executionMode).toBe('vercel_api');
    expect(okRes.body.jobs.some((j) => j.title === 'Associate Software Engineer')).toBe(true);
    const redditReports = okRes.body.sourceReports.filter((r) => String(r.sourceId).startsWith('reddit:'));
    expect(redditReports).toHaveLength(1); // disallowed sub stripped cleanly
    expect(redditReports[0].operationalStatus).toBe('rate_limited_or_blocked');
  });

  it('renders Scanned Listings cards with clickable links and expandable descriptions in Scan Report', async () => {
    const state = createInitialState();
    state.companies = [];
    const longDesc = '2027 batch fresher opening for Python and SQL engineers in Bengaluru. ' + 'A'.repeat(260);
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('127.0.0.1:3001')) {
        throw new Error('bridge offline');
      }
      if (String(url).includes('hn.algolia.com/api/v1/search_by_date')) {
        return { ok: true, status: 200, json: async () => ({ hits: [{ objectID: '888' }] }) };
      }
      if (String(url).includes('hn.algolia.com/api/v1/items/888')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            children: [
              {
                id: 889,
                created_at: new Date().toISOString(),
                text: `Acme AI | Junior Backend Engineer | Bengaluru, India | ${longDesc}`
              }
            ]
          })
        };
      }
      if (String(url).includes('reddit.com')) {
        return { ok: false, status: 403, json: async () => ({}) };
      }
      return { ok: false, status: 404, text: async () => '' };
    });

    try {
      render(<JobsView state={state} mutateState={(fn) => fn(state)} addToast={vi.fn()} onNavigate={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /Scan for Jobs/i }));
      const report = await screen.findByTestId('scan-report-drawer');
      const resultsList = within(report).getByTestId('scan-results-list');
      expect(within(resultsList).getByText('Junior Backend Engineer')).toBeInTheDocument();
      const postLink = within(resultsList).getByRole('link', { name: /View original post/i });
      expect(postLink).toHaveAttribute('href', 'https://news.ycombinator.com/item?id=889');

      // Expand full description toggle reveals complete text
      const expandBtn = within(resultsList).getByRole('button', { name: /Expand full description/i });
      fireEvent.click(expandBtn);
      expect(within(resultsList).getByRole('button', { name: /Collapse description/i })).toBeInTheDocument();
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('distinguishes HTTP errors and malformed JSON cleanly in runDeployedScan and runLocalBridgeScan', async () => {
    const httpErr = await runDeployedScan({}, { fetchImpl: async () => ({ ok: false, status: 502, json: async () => ({ ok: false, error: 'Upstream timeout' }) }) });
    expect(httpErr.ok).toBe(false);
    expect(httpErr.httpError).toBe(true);
    expect(httpErr.error).toBe('Upstream timeout');

    const badJson = await runLocalBridgeScan({}, { fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } }) });
    expect(badJson.ok).toBe(false);
    expect(badJson.malformedJson).toBe(true);
  });
});
