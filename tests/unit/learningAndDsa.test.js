import { describe, expect, it } from 'vitest';
import seedLinks from '../../data/seed-links.json';
import handler, { formatIsoDuration } from '../../api/fetch-job.js';
import { previewBackupRestore, applyBackupRestore, buildFullBackupPayload } from '../../src/domain/backupRestore.js';
import {
  LEARNING_SUBJECTS,
  addManualVideoToPlaylistInDraft,
  completeRevisionInDraft,
  computePatternHealthMap,
  computePlaylistProgress,
  getRevisionQueue,
  logDsaAttemptInDraft,
  mergeDsaProblemsNonDestructiveInDraft,
  mergeStarterRoadmapInDraft,
  rescheduleRevisionInDraft,
  togglePlaylistVideoInDraft,
  upsertPlaylistAndMergeVideosInDraft
} from '../../src/domain/learningAndDsa.js';
import { fetchPublicPlaylistMetadata } from '../../src/services/youtubePlaylist.js';
import { createInitialState } from '../../src/utils/storage.js';

describe('Unit 08 — DSA pattern health, attempts history, revisions & playlists', () => {
  it('enforces exact 0 / 1 / 2 attempted, exactly 50% vs <50%, and viewed-solution rules', () => {
    const draft = createInitialState();

    // 0 attempted -> Not started (never Weak)
    const emptyMap = computePatternHealthMap(draft.dsaProblems, draft.dsaAttempts, { todayIso: '2026-12-05' });
    const arrays0 = emptyMap.patterns.find((p) => p.pattern === 'Arrays & Hashing');
    expect(arrays0.health).toBe('Not started');
    expect(arrays0.attemptedCount).toBe(0);

    // 1 attempted with viewed_solution -> Insufficient data (NOT Weak because < 2 attempted)
    // Also viewed_solution MUST NOT count as independent
    logDsaAttemptInDraft(draft, {
      title: 'Two Sum',
      primaryPattern: 'Arrays & Hashing',
      secondaryPatterns: ['Two Pointers'],
      solveType: 'viewed_solution',
      nowIso: '2026-12-05T08:00:00.000Z'
    });
    const map1 = computePatternHealthMap(draft.dsaProblems, draft.dsaAttempts, { todayIso: '2026-12-05' });
    const arrays1 = map1.patterns.find((p) => p.pattern === 'Arrays & Hashing');
    expect(arrays1.attemptedCount).toBe(1);
    expect(arrays1.solvedIndependently).toBe(0);
    expect(arrays1.solvedAssisted).toBe(1);
    expect(arrays1.viewedSolutionCount).toBe(1);
    expect(arrays1.health).toBe('Insufficient data');
    // Multi-pattern problem counts once in unique total
    expect(map1.totals.uniqueProblems).toBe(1);

    // 2 attempted: 1 independent + 1 viewed_solution = 50% -> Developing (NOT Weak)
    logDsaAttemptInDraft(draft, {
      title: 'Valid Anagram',
      primaryPattern: 'Arrays & Hashing',
      solveType: 'independent',
      nowIso: '2026-12-05T08:10:00.000Z'
    });
    const map50 = computePatternHealthMap(draft.dsaProblems, draft.dsaAttempts, { todayIso: '2026-12-05' });
    const arrays50 = map50.patterns.find((p) => p.pattern === 'Arrays & Hashing');
    expect(arrays50.attemptedCount).toBe(2);
    expect(arrays50.solvedIndependently).toBe(1);
    expect(arrays50.independentPct).toBe(50);
    expect(arrays50.health).toBe('Developing');

    // Add 3rd problem solved with hint -> 1/3 (33% < 50%) -> Weak with reason
    logDsaAttemptInDraft(draft, {
      title: 'Contains Duplicate',
      primaryPattern: 'Arrays & Hashing',
      solveType: 'hint_used',
      nowIso: '2026-12-05T08:20:00.000Z'
    });
    const mapBelow50 = computePatternHealthMap(draft.dsaProblems, draft.dsaAttempts, { todayIso: '2026-12-05' });
    const arraysWeak = mapBelow50.patterns.find((p) => p.pattern === 'Arrays & Hashing');
    expect(arraysWeak.attemptedCount).toBe(3);
    expect(arraysWeak.solvedIndependently).toBe(1);
    expect(arraysWeak.health).toBe('Weak');
    expect(arraysWeak.reason).toContain('below 50%');
  });

  it('marks pattern Weak when overdue revisions >= 2 even if 100% solved independently', () => {
    const draft = createInitialState();

    logDsaAttemptInDraft(draft, {
      title: 'Binary Search',
      primaryPattern: 'Binary Search',
      solveType: 'independent',
      nowIso: '2026-12-01T09:00:00.000Z',
      nextRevisionDate: '2026-12-02'
    });
    // 1 overdue -> NOT Weak
    const mapOneOverdue = computePatternHealthMap(draft.dsaProblems, draft.dsaAttempts, { todayIso: '2026-12-05' });
    expect(mapOneOverdue.patterns.find((p) => p.pattern === 'Binary Search').overdueRevisions).toBe(1);
    expect(mapOneOverdue.patterns.find((p) => p.pattern === 'Binary Search').health).not.toBe('Weak');

    // 2nd overdue revision in same pattern -> Weak
    logDsaAttemptInDraft(draft, {
      title: 'Search a 2D Matrix',
      primaryPattern: 'Binary Search',
      solveType: 'independent',
      nowIso: '2026-12-01T10:00:00.000Z',
      nextRevisionDate: '2026-12-04'
    });
    const mapTwoOverdue = computePatternHealthMap(draft.dsaProblems, draft.dsaAttempts, { todayIso: '2026-12-05' });
    const bs = mapTwoOverdue.patterns.find((p) => p.pattern === 'Binary Search');
    expect(bs.overdueRevisions).toBe(2);
    expect(bs.health).toBe('Weak');
    expect(bs.reason).toContain('2 overdue revisions');
  });

  it('preserves reattempt history and prevents solved state from reverting across imports or backup merges', () => {
    const draft = createInitialState();
    const first = logDsaAttemptInDraft(draft, {
      id: 'nc-003',
      canonicalProblemId: 'nc-003',
      title: 'Two Sum',
      primaryPattern: 'Arrays & Hashing',
      solveType: 'independent',
      nowIso: '2026-12-01T10:00:00.000Z'
    });

    // Reattempt later using hint -> appends attempt #2, keeps independentSolved & solvedAt intact
    const second = logDsaAttemptInDraft(draft, {
      id: 'nc-003',
      canonicalProblemId: 'nc-003',
      title: 'Two Sum',
      primaryPattern: 'Arrays & Hashing',
      solveType: 'hint_used',
      nowIso: '2026-12-04T10:00:00.000Z'
    });

    expect(draft.dsaProblems).toHaveLength(1);
    expect(draft.dsaAttempts).toHaveLength(2);
    expect(first.problem.attemptCount).toBe(2);
    expect(second.problem.independentSolved).toBe(true);
    expect(second.problem.solvedAt).toBe('2026-12-01');
    expect(second.problem.masteryState).toBe('solved_independent');

    // Importing starter problem set (not_started) must never downgrade Two Sum
    mergeDsaProblemsNonDestructiveInDraft(draft, [
      { id: 'nc-003', canonicalProblemId: 'nc-003', title: 'Two Sum', primaryPattern: 'Arrays & Hashing', masteryState: 'not_started' },
      { id: 'nc-021', canonicalProblemId: 'nc-021', title: 'Valid Parentheses', primaryPattern: 'Stack', masteryState: 'not_started' }
    ]);
    const twoSum = draft.dsaProblems.find((p) => p.id === 'nc-003');
    expect(twoSum.independentSolved).toBe(true);
    expect(twoSum.attemptCount).toBe(2);

    // Non-overwriting backup merge protects solved state
    const staleBackup = buildFullBackupPayload(createInitialState());
    staleBackup.dsaProblems = [
      { ...twoSum, masteryState: 'not_started', independentSolved: false, attemptCount: 0, solvedAt: null }
    ];
    const preview = previewBackupRestore(staleBackup, draft, createInitialState);
    const { nextState: restored } = applyBackupRestore(preview, draft, { overwriteUserFields: false });
    expect(restored.dsaProblems.find((p) => p.id === 'nc-003').independentSolved).toBe(true);
  });

  it('computes revision dates from editable intervals and handles completion & rescheduling', () => {
    const draft = createInitialState();
    draft.userPreferences.revisionIntervalsDays = [2, 5, 10];

    const { problem } = logDsaAttemptInDraft(draft, {
      title: 'Invert Binary Tree',
      primaryPattern: 'Trees',
      solveType: 'independent',
      nowIso: '2026-12-01T10:00:00.000Z'
    });
    expect(problem.nextRevisionDate).toBe('2026-12-03'); // stage 0 => +2 days

    // Complete revision on 2026-12-03 -> stage 1 => +5 days
    completeRevisionInDraft(draft, problem.canonicalProblemId, {
      solveType: 'independent',
      nowIso: '2026-12-03T10:00:00.000Z'
    });
    expect(problem.nextRevisionDate).toBe('2026-12-08');

    rescheduleRevisionInDraft(draft, problem.canonicalProblemId, '2026-12-10', 'Exam week shift');
    expect(problem.nextRevisionDate).toBe('2026-12-10');

    const queue = getRevisionQueue(draft.dsaProblems, '2026-12-10');
    expect(queue.dueToday.map((p) => p.title)).toContain('Invert Binary Tree');
  });

  it('handles playlist API failures, deduplicates video metadata, and preserves manual checkboxes on refresh', async () => {
    const failRes = await fetchPublicPlaylistMetadata(
      'https://www.youtube.com/playlist?list=PLBlnK6fEyqRggZZgYpPMUxdY1CYkZtARR',
      {
        fetchImpl: async () =>
          new Response(JSON.stringify({ ok: false, error: 'Missing YOUTUBE_API_KEY' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          })
      }
    );
    expect(failRes.ok).toBe(false);
    expect(failRes.fallbackRequired).toBe(true);

    const draft = createInitialState();
    const pl = upsertPlaylistAndMergeVideosInDraft(draft, {
      playlistMeta: {
        url: 'https://www.youtube.com/playlist?list=PLBlnK6fEyqRggZZgYpPMUxdY1CYkZtARR',
        title: 'Neso Academy C Programming'
      },
      videos: [
        { videoId: 'v1', title: 'Intro to C', position: 0, duration: '12:00' },
        { videoId: 'v1', title: 'Intro to C (dup)', position: 0, duration: '12:00' }, // duplicate metadata!
        { videoId: 'v2', title: 'Pointers in C', position: 1, duration: '18:30' }
      ],
      syncStatus: 'synced'
    });

    expect(draft.playlistVideos).toHaveLength(2);

    // Mark video 1 locally completed
    const v1Record = draft.playlistVideos.find((v) => v.videoId === 'v1');
    togglePlaylistVideoInDraft(draft, v1Record.id, true);
    expect(computePlaylistProgress(pl.id, draft.playlistVideos).percentage).toBe(50);

    // Refresh metadata: v1 remains completed, v2 removed -> marked unavailable, v3 added
    upsertPlaylistAndMergeVideosInDraft(draft, {
      playlistMeta: { url: pl.url, title: 'Neso Academy C Programming' },
      videos: [
        { videoId: 'v1', title: 'Intro to C', position: 0, duration: '12:00' },
        { videoId: 'v3', title: 'Structs in C', position: 1, duration: '15:00' }
      ],
      syncStatus: 'synced'
    });

    const refreshedV1 = draft.playlistVideos.find((v) => v.videoId === 'v1');
    const refreshedV2 = draft.playlistVideos.find((v) => v.videoId === 'v2');
    const refreshedV3 = draft.playlistVideos.find((v) => v.videoId === 'v3');
    expect(refreshedV1.completed).toBe(true);
    expect(refreshedV2.unavailable).toBe(true);
    expect(refreshedV3.completed).toBe(false);

    // Manual video tracking works when API is unavailable
    const manualPl = upsertPlaylistAndMergeVideosInDraft(draft, {
      playlistMeta: { url: 'https://www.youtube.com/playlist?list=PLMANUAL123456', title: 'Manual Track' },
      videos: [],
      syncStatus: 'manual_only',
      sourceError: failRes.error
    });
    const mv = addManualVideoToPlaylistInDraft(draft, manualPl.id, { title: 'Custom C Lecture 1', duration: '20:00' });
    togglePlaylistVideoInDraft(draft, mv.id, true);
    expect(computePlaylistProgress(manualPl.id, draft.playlistVideos).completedCount).toBe(1);
  });

  it('covers all 18 subjects (16 core + Web Development + AI/ML Engineering), includes Python & C resources honestly, and keeps API key server-side', async () => {
    expect(LEARNING_SUBJECTS).toHaveLength(18);
    const draft = createInitialState();
    const added = mergeStarterRoadmapInDraft(draft);
    expect(added).toBe(18);
    expect(new Set(draft.learningItems.map((i) => i.category)).size).toBe(18);

    // Seed links include Python and C entries with honest unverified / link_pending status
    const names = seedLinks.resources.map((r) => r.name);
    expect(names).toContain('CodeWithHarry Python');
    expect(names).toContain('Neso Academy C Programming');
    expect(names).toContain('C LeetCode Practice Playlist');
    for (const r of seedLinks.resources) {
      expect(r.verified).toBe(false);
    }

    // Serverless helper returns structured 503 fallback when YOUTUBE_API_KEY is unset
    const prevKey = process.env.YOUTUBE_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
    try {
      let statusCode = 0;
      let body = null;
      const res = {
        status(code) {
          statusCode = code;
          return {
            json(data) {
              body = data;
              return data;
            }
          };
        }
      };
      await handler(
        { method: 'POST', body: { mode: 'youtube_playlist', url: 'https://www.youtube.com/playlist?list=PLot-Xpkr5KC7ycmmNDS_n6GvESkf9G6He' } },
        res
      );
      expect(statusCode).toBe(503);
      expect(body.fallbackRequired).toBe(true);
      expect(formatIsoDuration('PT1H02M05S')).toBe('1:02:05');
      expect(formatIsoDuration('PT14M9S')).toBe('14:09');
    } finally {
      if (prevKey !== undefined) process.env.YOUTUBE_API_KEY = prevKey;
    }
  });
});
