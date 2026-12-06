import { describe, expect, it } from 'vitest';
import handler from '../../api/fetch-job.js';
import { SEED_LEARNING_RESOURCES } from '../../src/data/learningResources.js';
import { sqlPatternsData, SQL_TOPICS } from '../../src/data/sqlPatterns.js';
import {
  applyBackupRestore,
  buildFullBackupPayload,
  previewBackupRestore
} from '../../src/domain/backupRestore.js';
import { createJob } from '../../src/domain/canonicalModel.js';
import { deduplicateJobsCanonical } from '../../src/domain/jobDeduplication.js';
import { mergeFeedSnapshotIntoState } from '../../src/domain/jobRefresh.js';
import {
  LEARNING_SUBJECTS,
  addEvidenceThreadToResourceInDraft,
  computePatternHealthMap,
  computeSqlHealthMap,
  evaluateProblemIntelligence,
  logDsaAttemptInDraft,
  markPlaylistUpToVideoInDraft,
  mergeStarterRoadmapInDraft,
  restorePlaylistBatchUndoInDraft,
  setPlaylistVideoStatusInDraft,
  upsertPlaylistAndMergeVideosInDraft
} from '../../src/domain/learningAndDsa.js';
import { migrateStateToLatest } from '../../src/domain/migrations.js';
import {
  importLinkedInApplicationsInDraft,
  importPlatformSubmissionsInDraft,
  parseLinkedInApplicationsCsv,
  parseUserExportSubmissions,
  syncCodeforcesAccount,
  syncNeetcodeGithubRepo,
  verifyCodeforcesHandle
} from '../../src/domain/platformConnectors.js';
import {
  ASG7_GITHUB_REPOS_SNAPSHOT,
  evaluateProjectDecisionScore,
  fetchGithubReposForUser,
  mergeGithubReposInDraft
} from '../../src/domain/projectsAndCredentials.js';
import { validateStateIntegrity } from '../../src/domain/validation.js';
import { createInitialState } from '../../src/utils/storage.js';

describe('Part 1 & Part 2 Solutions Specification — Comprehensive Verification', () => {
  it('Unit B: seeds all 12 SQL topic groups and isolates SQL health from DSA health', () => {
    expect(sqlPatternsData).toHaveLength(12);
    expect(SQL_TOPICS).toHaveLength(12);

    const draft = createInitialState();
    logDsaAttemptInDraft(draft, {
      domain: 'sql',
      title: 'Department Top Three Salaries',
      platform: 'LeetCode SQL',
      primaryPattern: 'Window functions',
      dialect: 'PostgreSQL',
      solveType: 'independent',
      nowIso: '2026-12-05T09:00:00Z'
    });
    logDsaAttemptInDraft(draft, {
      domain: 'sql',
      title: 'Consecutive Numbers',
      platform: 'LeetCode SQL',
      primaryPattern: 'Data analysis patterns',
      dialect: 'PostgreSQL',
      solveType: 'hint_used',
      nowIso: '2026-12-05T09:10:00Z'
    });

    const dsaMap = computePatternHealthMap(draft.dsaProblems, draft.dsaAttempts);
    const sqlMap = computeSqlHealthMap(draft.dsaProblems, draft.dsaAttempts);

    expect(dsaMap.totals.uniqueProblems).toBe(0);
    expect(sqlMap.totals.uniqueProblems).toBe(2);
    expect(sqlMap.totals.uniqueIndependentSolved).toBe(1);
    expect(sqlMap.patterns.find((p) => p.pattern === 'Window functions').solvedIndependently).toBe(1);
    expect(sqlMap.patterns.find((p) => p.pattern === 'Joins').health).toBe('Not started');
  });

  it('Unit C & D: verifies & syncs Codeforces with rate limit, idempotency, null percentiles, and evidence-based recommendations', async () => {
    const sleepCalls = [];
    const fetchMock = async (url) => {
      if (url.includes('user.info')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            result: [{ handle: 'cf_tester', firstName: 'Anubhav', rating: 1350, rank: 'pupil' }]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('user.status')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            result: [
              {
                id: 9001,
                creationTimeSeconds: 1764900000,
                programmingLanguage: 'Python 3',
                verdict: 'OK',
                timeConsumedMillis: 62,
                memoryConsumedBytes: 1048576,
                problem: { contestId: 1900, index: 'A', name: 'Cover in Water', rating: 800, tags: ['greedy'] }
              },
              {
                id: 9002,
                creationTimeSeconds: 1764899000,
                programmingLanguage: 'Python 3',
                verdict: 'WRONG_ANSWER',
                timeConsumedMillis: 31,
                memoryConsumedBytes: 512000,
                problem: { contestId: 1900, index: 'A', name: 'Cover in Water', rating: 800, tags: ['greedy'] }
              }
            ]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ status: 'OK', result: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    const verify = await verifyCodeforcesHandle('cf_tester', { fetchImpl: fetchMock });
    expect(verify.ok).toBe(true);
    expect(verify.profile.handle).toBe('cf_tester');

    const syncRes = await syncCodeforcesAccount('cf_tester', {
      fetchImpl: fetchMock,
      sleepImpl: async (ms) => sleepCalls.push(ms),
      minIntervalMs: 2050
    });
    expect(syncRes.ok).toBe(true);
    expect(sleepCalls).toEqual([2050, 2050]);
    expect(syncRes.submissions).toHaveLength(2);
    expect(syncRes.submissions[0].submission.runtimePercentile).toBeNull();
    expect(syncRes.submissions[0].submission.memoryPercentile).toBeNull();

    const draft = createInitialState();
    const firstImport = importPlatformSubmissionsInDraft(draft, syncRes.submissions, {
      provider: 'codeforces',
      handle: 'cf_tester'
    });
    expect(firstImport.importedSubmissions).toBe(2);
    expect(firstImport.newProblems).toBe(1);

    // Imported accepted submission must NOT auto-claim independent solve
    const cfProb = draft.dsaProblems[0];
    expect(cfProb.platformAccepted).toBe(true);
    expect(cfProb.independentSolved).toBe(false);
    expect(cfProb.runtimePercentile).toBeNull();

    // User adds personal note; repeat sync must be idempotent and preserve notes
    cfProb.mistakeNotes = 'Watch out for consecutive dots edge case';
    const repeatImport = importPlatformSubmissionsInDraft(draft, syncRes.submissions, {
      provider: 'codeforces',
      handle: 'cf_tester'
    });
    expect(repeatImport.importedSubmissions).toBe(0);
    expect(repeatImport.skippedDuplicates).toBe(2);
    expect(draft.dsaAttempts).toHaveLength(2);
    expect(draft.dsaProblems[0].mistakeNotes).toContain('consecutive dots');

    const recs = evaluateProblemIntelligence(cfProb, draft.dsaAttempts);
    expect(recs.some((r) => r.id === 'rec-reattempt-independent')).toBe(true);

    // CSV user export import preview & parse
    const csvRes = parseUserExportSubmissions(
      'Two Sum,Accepted,Python,40,91.2,https://leetcode.com/problems/two-sum/,2026-12-05',
      'leetcode'
    );
    expect(csvRes.ok).toBe(true);
    expect(csvRes.rows[0].submission.runtimePercentile).toBe(91.2);
  });

  it('Unit E: preserves multi-source provenance (LinkedIn + Greenhouse + Reddit), prefers employer apply URL, and preserves Applied status', () => {
    const linkedinJob = createJob({
      company: 'Razorpay',
      title: 'Backend Engineer',
      location: 'Bengaluru',
      provider: 'linkedin',
      sourceType: 'manual_only',
      officialApplicationUrl: 'https://www.linkedin.com/jobs/view/123456',
      sourceUrl: 'https://www.linkedin.com/jobs/view/123456',
      applicationStatus: 'Applied'
    });
    const atsJob = createJob({
      company: 'Razorpay',
      title: 'Backend Engineer',
      location: 'Bengaluru',
      provider: 'greenhouse',
      atsProvider: 'greenhouse',
      sourceType: 'ats_public',
      officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/999',
      sourceUrl: 'https://boards.greenhouse.io/razorpay/jobs/999'
    });
    const redditJob = createJob({
      company: 'Razorpay',
      title: 'Backend Engineer',
      location: 'Bengaluru',
      provider: 'reddit',
      subreddit: 'r/developersIndia',
      sourceType: 'manual_only',
      officialApplicationUrl: 'https://www.reddit.com/r/developersIndia/comments/abc123/',
      sourceUrl: 'https://www.reddit.com/r/developersIndia/comments/abc123/'
    });

    const deduped = deduplicateJobsCanonical([linkedinJob, atsJob, redditJob]);
    expect(deduped.jobs).toHaveLength(1);
    const merged = deduped.jobs[0];
    expect(merged.sources).toHaveLength(3);
    expect(merged.sources.map((s) => s.provider)).toEqual(
      expect.arrayContaining(['linkedin', 'greenhouse', 'reddit'])
    );
    expect(merged.officialApplicationUrl).toBe('https://boards.greenhouse.io/razorpay/jobs/999');
    expect(merged.applicationStatus).toBe('Applied');

    // Feed refresh keeps Applied status intact
    const state = createInitialState();
    state.jobs = [merged];
    const refreshed = mergeFeedSnapshotIntoState(state, {
      jobs: [
        {
          company: 'Razorpay',
          title: 'Backend Engineer',
          location: 'Bengaluru',
          sourceType: 'ats_public',
          atsProvider: 'greenhouse',
          officialApplicationUrl: 'https://boards.greenhouse.io/razorpay/jobs/999'
        }
      ]
    });
    expect(refreshed.nextState.jobs[0].applicationStatus).toBe('Applied');
  });

  it('Unit G, H, I, K: enforces honest resource verification, playlist ticks + undo + backup, roadmap resourceIds, and 2-thread Reddit evidence', async () => {
    // Nothing in SEED_LEARNING_RESOURCES may be pre-marked verified
    for (const r of SEED_LEARNING_RESOURCES) {
      expect(r.verification.status).not.toBe('verified');
    }

    // Batch link checker marks broken URLs honestly
    let batchBody = null;
    await handler(
      {
        method: 'POST',
        body: {
          mode: 'check_resource_batch',
          items: [{ id: 'bad1', url: 'http://127.0.0.1/private' }]
        }
      },
      {
        status() {
          return {
            json(d) {
              batchBody = d;
            }
          };
        }
      }
    );
    expect(batchBody.results[0].verificationStatus).toBe('broken');

    // Playlist to-do ticks + mark-all-up-to-here + undo + non-destructive re-import + backup/restore
    const draft = createInitialState();
    const pl = upsertPlaylistAndMergeVideosInDraft(draft, {
      playlistMeta: { url: 'https://www.youtube.com/playlist?list=PLTEST123456', title: 'Test Course' },
      videos: [
        { videoId: 'v1', title: 'Vid 1', position: 0 },
        { videoId: 'v2', title: 'Vid 2', position: 1 },
        { videoId: 'v3', title: 'Vid 3', position: 2 }
      ],
      syncStatus: 'synced'
    });
    const v1 = draft.playlistVideos.find((v) => v.videoId === 'v1');
    const v2 = draft.playlistVideos.find((v) => v.videoId === 'v2');
    const v3 = draft.playlistVideos.find((v) => v.videoId === 'v3');

    const undoSnap = markPlaylistUpToVideoInDraft(draft, pl.id, v2.id);
    expect(v1.completed).toBe(true);
    expect(v2.completed).toBe(true);
    expect(v3.completed).toBe(false);
    expect(draft.resourceProgress.length).toBeGreaterThanOrEqual(2);

    restorePlaylistBatchUndoInDraft(draft, undoSnap);
    expect(v1.completed).toBe(false);
    expect(v2.completed).toBe(false);

    setPlaylistVideoStatusInDraft(draft, v1.id, { status: 'done', resourceId: pl.id });
    expect(v1.completed).toBe(true);

    // Roadmap merge attaches resourceIds without overwriting notes
    mergeStarterRoadmapInDraft(draft);
    expect(draft.learningItems).toHaveLength(LEARNING_SUBJECTS.length);
    const pyItem = draft.learningItems.find((i) => i.category === 'Python fundamentals');
    expect(pyItem.resourceIds.length).toBeGreaterThan(0);
    pyItem.notes = 'Keep my custom note';
    mergeStarterRoadmapInDraft(draft);
    expect(draft.learningItems.find((i) => i.category === 'Python fundamentals').notes).toBe('Keep my custom note');

    // Reddit evidence requires >= 2 independent threads before community_validated
    const dbmsRes = draft.learningResources.find((r) => r.id === 'res_cand_dbms');
    expect(dbmsRes.provenance).toBe('candidate');
    addEvidenceThreadToResourceInDraft(draft, 'res_cand_dbms', {
      url: 'https://www.reddit.com/r/learnprogramming/comments/t1/',
      note: 'Thread 1'
    });
    expect(dbmsRes.provenance).toBe('candidate');
    addEvidenceThreadToResourceInDraft(draft, 'res_cand_dbms', {
      url: 'https://www.reddit.com/r/developersIndia/comments/t2/',
      note: 'Thread 2'
    });
    expect(dbmsRes.provenance).toBe('community_validated');
  });

  it('Unit L & M: imports all 19 asg-7 repos idempotently, handles rate limits, checks NeetCode GitHub Sync, and validates backup/migration', async () => {
    expect(ASG7_GITHUB_REPOS_SNAPSHOT).toHaveLength(19);
    const draft = createInitialState();

    const firstMerge = mergeGithubReposInDraft(draft, ASG7_GITHUB_REPOS_SNAPSHOT);
    expect(firstMerge.added).toBe(19);
    const resumeIq = draft.projects.find((p) => p.name === 'resumeiq');
    expect(evaluateProjectDecisionScore(resumeIq).hasEnoughData).toBe(false);
    expect(evaluateProjectDecisionScore(resumeIq).label).toBe('Not enough data');

    resumeIq.decision = 'done';
    resumeIq.notes = 'User decision preserved';

    const secondMerge = mergeGithubReposInDraft(draft, ASG7_GITHUB_REPOS_SNAPSHOT);
    expect(secondMerge.added).toBe(0);
    expect(draft.projects).toHaveLength(19);
    expect(draft.projects.find((p) => p.name === 'resumeiq').decision).toBe('done');
    expect(draft.projects.find((p) => p.name === 'resumeiq').notes).toBe('User decision preserved');

    // Rate-limited GitHub fetch fails honestly
    const rateRes = await fetchGithubReposForUser('asg-7', {
      fetchImpl: async () => new Response('rate limit', { status: 403 })
    });
    expect(rateRes.ok).toBe(false);
    expect(rateRes.rateLimited).toBe(true);

    // NeetCode GitHub Sync never infers acceptance without explicit confirmation
    const ncRes = await syncNeetcodeGithubRepo('asg-7/neetcode-submissions', {
      userConfirmedAcceptedOnly: false,
      fetchImpl: async (url) => {
        if (url.includes('/git/trees/')) {
          return new Response(
            JSON.stringify({ tree: [{ type: 'blob', path: 'python/0001-two-sum.py', sha: 'abc' }] }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
      }
    });
    expect(ncRes.ok).toBe(true);
    expect(ncRes.submissions[0].submission.accepted).toBe(false);

    // Backup, restore & 2027.3 -> 2027.4 migration integrity
    const legacy2027_3 = { ...createInitialState(), schemaVersion: '2027.3' };
    const migRes = migrateStateToLatest(legacy2027_3, createInitialState);
    expect(migRes.ok).toBe(true);
    expect(migRes.state.learningResources.length).toBeGreaterThan(0);

    const backup = buildFullBackupPayload(draft);
    const target = createInitialState();
    const preview = previewBackupRestore(backup, target, createInitialState);
    expect(preview.ok).toBe(true);
    const restored = applyBackupRestore(preview, target);
    expect(restored.ok).toBe(true);
    expect(validateStateIntegrity(restored.nextState).valid).toBe(true);
  });

  it('Account Sync Hub: parses LinkedIn Data Export CSV, HackerRank GDPR/URL exports, LeetSync folder structure, and populates uncertain review queue', async () => {
    const liCsv = [
      'Application Date,Contact Email,Company Name,Job Title,Job Url,Resume Name',
      '2026-12-01,hr@acme.example,Acme Corp,Junior Data Analyst,https://www.linkedin.com/jobs/view/555111,Resume_2027.pdf',
      '2026-12-02,,Beta AI,Applied ML Engineer,https://www.linkedin.com/jobs/view/555222,Resume_2027.pdf'
    ].join('\n');
    const liParsed = parseLinkedInApplicationsCsv(liCsv);
    expect(liParsed.ok).toBe(true);
    expect(liParsed.rows).toHaveLength(2);
    expect(liParsed.rows[0].status).toBe('Applied');

    const draft = createInitialState();
    const liFirst = importLinkedInApplicationsInDraft(draft, liParsed.rows);
    expect(liFirst.added).toBe(2);
    const liSecond = importLinkedInApplicationsInDraft(draft, liParsed.rows);
    expect(liSecond.added).toBe(0);
    expect(liSecond.skippedDuplicates).toBe(2);

    // HackerRank GDPR JSON + bulk URL parsing
    const hrRes = parseUserExportSubmissions(
      JSON.stringify({
        models: [
          { id: 'hr-1', challenge_name: 'Custom Unknown Puzzle', challenge_slug: 'custom-unknown-puzzle', status: 'Accepted', language: 'Python' }
        ]
      }),
      'hackerrank'
    );
    expect(hrRes.ok).toBe(true);
    const impHr = importPlatformSubmissionsInDraft(draft, hrRes.rows, { provider: 'hackerrank' });
    expect(impHr.newProblems).toBe(1);
    expect(draft.userPreferences.syncReviewQueue.length).toBe(1);

    // LeetSync / LeetHub folder-based solution path (e.g. 0001-two-sum/solution.py)
    const lhRes = await syncNeetcodeGithubRepo('user/leethub', {
      providerId: 'leethub_github_sync',
      userConfirmedAcceptedOnly: true,
      fetchImpl: async (url) => {
        if (url.includes('/git/trees/')) {
          return new Response(
            JSON.stringify({ tree: [{ type: 'blob', path: '0001-two-sum/solution.py', sha: 'x1' }] }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
      }
    });
    expect(lhRes.ok).toBe(true);
    expect(lhRes.submissions[0].submission.provider).toBe('leethub_github_sync');
    expect(lhRes.submissions[0].problemMeta.title.toLowerCase()).toBe('two sum');
  });
});
