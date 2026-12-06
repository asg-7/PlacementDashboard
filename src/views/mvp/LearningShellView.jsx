import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, StateBanner } from '../../components/shared/StatePatterns';
import { createJob, createJobSource, createLearningItem, createLearningResource } from '../../domain/canonicalModel';
import { findDuplicateMatch, pickPreferredApplyUrl } from '../../domain/jobDeduplication';
import { classifyJobEligibility } from '../../domain/jobClassifier';
import { prepareJobDescriptionForStorage } from '../../utils/jdCompression';
import {
  LEARNING_LEVELS,
  LEARNING_STATUSES,
  LEARNING_SUBJECTS,
  addEvidenceThreadToResourceInDraft,
  addManualVideoToPlaylistInDraft,
  computePatternHealthMap,
  computePlaylistProgress,
  computeSqlHealthMap,
  mapTopicKeyToSubject,
  markPlaylistUpToVideoInDraft,
  mergeDsaProblemsNonDestructiveInDraft,
  mergeStarterRoadmapInDraft,
  restorePlaylistBatchUndoInDraft,
  setPlaylistVideoStatusInDraft,
  updateResourceVerificationInDraft,
  upsertPlaylistAndMergeVideosInDraft
} from '../../domain/learningAndDsa';
import {
  PROVENANCE_LABELS,
  SEED_LEARNING_RESOURCES,
  VERIFICATION_LABELS
} from '../../data/learningResources';
import { neetcodeTopics } from '../../data/neetcode150';
import { striverTopics } from '../../data/striverSheet';
import {
  checkPublicResourceBatch,
  checkPublicResourceUrl,
  extractYoutubePlaylistId,
  fetchPublicPlaylistMetadata,
  resolveYoutubePlaylistCandidates
} from '../../services/youtubePlaylist';

const VERIFICATION_BADGE = {
  verified: 'likely_eligible',
  seen_in_source: 'neutral',
  unverified: 'neutral',
  link_pending: 'warn',
  broken: 'not_eligible',
  unreachable: 'not_eligible'
};

const REDDIT_SOURCES = [
  {
    name: 'r/developersIndia',
    slug: 'developersIndia',
    url: 'https://www.reddit.com/r/developersIndia/',
    role: 'Primary source for India job leads, referrals, salaries & interview threads.',
    badge: 'India Focus',
    searches: [
      { label: 'Hiring / Jobs', q: 'hiring OR fresher OR referral' },
      { label: 'Interview Exp', q: 'interview experience' },
      { label: 'Resources', q: 'roadmap OR resources OR playlist' }
    ]
  },
  {
    name: 'r/leetcode',
    slug: 'leetcode',
    url: 'https://www.reddit.com/r/leetcode/',
    role: 'Interview experiences, problem discussions, company patterns & offers.',
    badge: 'DSA & Interviews',
    searches: [
      { label: 'Interview Exp', q: 'interview experience' },
      { label: 'Resources', q: 'striver OR neetcode OR playlist' }
    ]
  },
  {
    name: 'r/learnprogramming',
    slug: 'learnprogramming',
    url: 'https://www.reddit.com/r/learnprogramming/',
    role: 'Primary evidence source for beginner learning resources & FAQs.',
    badge: 'Resource Validation',
    searches: [
      { label: 'OS / DBMS / CN', q: 'operating systems OR dbms OR networking' },
      { label: 'Web / Backend', q: 'web development OR react OR backend' }
    ]
  },
  {
    name: 'r/cscareerquestions',
    slug: 'cscareerquestions',
    url: 'https://www.reddit.com/r/cscareerquestions/',
    role: 'Career and job-market discussion (largely US-centred).',
    badge: 'US-Centred',
    searches: [
      { label: 'New Grad', q: 'new grad OR entry level' },
      { label: 'Resume / Prep', q: 'resume OR portfolio' }
    ]
  },
  {
    name: 'r/programming',
    slug: 'programming',
    url: 'https://www.reddit.com/r/programming/',
    role: 'General engineering news and technical discussions (low priority for jobs).',
    badge: 'General Engineering',
    searches: [{ label: 'Architecture', q: 'system design OR database' }]
  }
];

function buildExactVideoUrl(video, playlistUrl = '') {
  const plId = extractYoutubePlaylistId(playlistUrl);
  if (video.videoId && plId) {
    return `https://www.youtube.com/watch?v=${video.videoId}&list=${plId}`;
  }
  return video.url || (video.videoId ? `https://www.youtube.com/watch?v=${video.videoId}` : '');
}

export default function LearningShellView({ state, mutateState, addToast, onNavigate, focusedTopic = '' }) {
  const initialSubject = mapTopicKeyToSubject(focusedTopic) || 'all';
  // Section 16: Playlists (To-do) is the default landing sub-tab
  const [subTab, setSubTab] = useState('playlists'); // playlists | roadmap | practice | library | community | build
  const [subjectFilter, setSubjectFilter] = useState(initialSubject);
  const [editingItem, setEditingItem] = useState(null);
  const [playlistUrlInput, setPlaylistUrlInput] = useState('');
  const [playlistTitleInput, setPlaylistTitleInput] = useState('');
  const [padhoUrlInput, setPadhoUrlInput] = useState('');
  const [importingPlaylist, setImportingPlaylist] = useState(false);

  // Playlist per-card controls
  const [hideCompletedMap, setHideCompletedMap] = useState({});
  const [videoSearchMap, setVideoSearchMap] = useState({});
  const [videoFilterMap, setVideoFilterMap] = useState({});
  const [videoSortMap, setVideoSortMap] = useState({});
  const [undoSnapshot, setUndoSnapshot] = useState(null); // { playlistId, items }
  const [expandedPlaylistId, setExpandedPlaylistId] = useState(null);
  const [directoryExpanded, setDirectoryExpanded] = useState(false);

  // Link verification & YouTube resolver state
  const [checkingResourceId, setCheckingResourceId] = useState(null);
  const [batchChecking, setBatchChecking] = useState(false);
  const [replacingResourceId, setReplacingResourceId] = useState(null);
  const [replaceUrlDraft, setReplaceUrlDraft] = useState('');
  const [candidateChoices, setCandidateChoices] = useState(null); // { resourceId, candidates }

  // Applied ML <-> AI/ML Engineering link offer (never silently merge)
  const [linkAppliedToAiMl, setLinkAppliedToAiMl] = useState(false);

  // Community forms
  const [redditJobForm, setRedditJobForm] = useState({
    subreddit: 'r/developersIndia',
    postUrl: '',
    company: '',
    title: '',
    applyUrl: '',
    description: ''
  });
  const [evidenceForm, setEvidenceForm] = useState({
    resourceId: SEED_LEARNING_RESOURCES[0]?.id || '',
    url: '',
    note: ''
  });
  const [igForm, setIgForm] = useState({ title: '', subject: 'Web Development', url: '', note: '' });

  const learningItems = useMemo(() => state?.learningItems || [], [state?.learningItems]);
  const playlists = useMemo(() => state?.playlists || [], [state?.playlists]);
  const playlistVideos = useMemo(() => state?.playlistVideos || [], [state?.playlistVideos]);
  const learningResources = useMemo(
    () =>
      Array.isArray(state?.learningResources) && state.learningResources.length > 0
        ? state.learningResources
        : SEED_LEARNING_RESOURCES,
    [state?.learningResources]
  );

  const dsaStats = useMemo(
    () => computePatternHealthMap(state?.dsaProblems || [], state?.dsaAttempts || []),
    [state?.dsaProblems, state?.dsaAttempts]
  );
  const sqlStats = useMemo(
    () => computeSqlHealthMap(state?.dsaProblems || [], state?.dsaAttempts || []),
    [state?.dsaProblems, state?.dsaAttempts]
  );

  const filteredItems = useMemo(() => {
    if (subjectFilter === 'all') return learningItems;
    if (linkAppliedToAiMl && (subjectFilter === 'Applied ML' || subjectFilter === 'AI/ML Engineering')) {
      return learningItems.filter((i) => i.category === 'Applied ML' || i.category === 'AI/ML Engineering');
    }
    return learningItems.filter((item) => item.category === subjectFilter);
  }, [learningItems, subjectFilter, linkAppliedToAiMl]);

  const handleLoadStarterRoadmap = () => {
    let added = 0;
    mutateState?.((draft) => {
      added = mergeStarterRoadmapInDraft(draft);
    });
    addToast?.(`Added ${added} starter topics across ${LEARNING_SUBJECTS.length} subjects ✓`, 'success');
  };

  const handleSaveLearningItem = (e) => {
    e.preventDefault();
    const f = e.target;
    const topic = f.topic.value.trim();
    if (!topic) {
      addToast?.('Topic name is required', 'warning');
      return;
    }

    const payload = createLearningItem({
      id: editingItem?.id,
      topic,
      category: f.category.value,
      level: f.level.value,
      status: f.status.value,
      plannedMinutes: Number(f.plannedMinutes.value) || 0,
      actualMinutes: Number(f.actualMinutes.value) || 0,
      resourceUrl: f.resourceUrl.value.trim(),
      resourceIds: editingItem?.resourceIds || [],
      notes: f.notes.value.trim(),
      nextAction: f.nextAction.value.trim(),
      updatedAt: new Date().toISOString()
    });

    mutateState?.((draft) => {
      if (!Array.isArray(draft.learningItems)) draft.learningItems = [];
      const idx = draft.learningItems.findIndex((x) => x.id === payload.id);
      if (idx >= 0) draft.learningItems[idx] = payload;
      else draft.learningItems.unshift(payload);
    });
    setEditingItem(null);
    addToast?.(`Saved learning item "${topic}" ✓`, 'success');
  };

  const handleImportPlaylistUrl = async (rawUrl, titleOverride = '', subject = '') => {
    const url = String(rawUrl || '').trim();
    if (!url) {
      addToast?.('Enter a YouTube playlist URL', 'warning');
      return;
    }
    setImportingPlaylist(true);
    try {
      const res = await fetchPublicPlaylistMetadata(url);
      mutateState?.((draft) => {
        if (res.ok) {
          upsertPlaylistAndMergeVideosInDraft(draft, {
            playlistMeta: {
              url: res.playlist.url || url,
              title: titleOverride || res.playlist.title,
              channel: res.playlist.channel || subject,
              videoCount: res.playlist.videoCount
            },
            videos: res.videos,
            syncStatus: 'synced',
            sourceError: null
          });
        } else {
          upsertPlaylistAndMergeVideosInDraft(draft, {
            playlistMeta: {
              url,
              title: titleOverride || 'Manual Playlist',
              channel: subject
            },
            videos: [],
            syncStatus: 'manual_only',
            sourceError: res.error
          });
        }
      });

      if (res.ok) {
        addToast?.(`Imported "${res.playlist.title}" (${res.videos.length} videos) ✓`, 'success');
      } else {
        addToast?.(`Playlist saved in manual mode: ${res.error}`, 'warning');
      }
    } finally {
      setImportingPlaylist(false);
    }
  };

  const handleImportPlaylist = async (e) => {
    e.preventDefault();
    await handleImportPlaylistUrl(playlistUrlInput, playlistTitleInput.trim());
    setPlaylistUrlInput('');
    setPlaylistTitleInput('');
  };

  const handleSavePadhoPlaylist = async (e) => {
    e.preventDefault();
    const url = padhoUrlInput.trim();
    if (!url) {
      addToast?.('Paste your saved Padho with Pratyush playlist URL first', 'warning');
      return;
    }
    mutateState?.((draft) => {
      updateResourceVerificationInDraft(draft, 'res_padho_pratyush_playlist', {
        url,
        status: 'seen_in_source',
        method: 'manual_user_check',
        checkedAt: new Date().toISOString(),
        note: 'User-provided saved Padho with Pratyush playlist URL.'
      });
    });
    await handleImportPlaylistUrl(url, 'Padho with Pratyush — Saved AI/ML Playlist', 'AI/ML Engineering');
    setPadhoUrlInput('');
  };

  const handleResyncPlaylist = async (pl) => {
    const res = await fetchPublicPlaylistMetadata(pl.url);
    mutateState?.((draft) => {
      if (res.ok) {
        upsertPlaylistAndMergeVideosInDraft(draft, {
          playlistMeta: { ...res.playlist, id: pl.id, url: pl.url },
          videos: res.videos,
          syncStatus: 'synced',
          sourceError: null
        });
      } else {
        const target = (draft.playlists || []).find((x) => x.id === pl.id);
        if (target) {
          target.sourceError = res.error;
          target.syncStatus = 'manual_only';
        }
      }
    });
    addToast?.(
      res.ok
        ? `Refreshed "${pl.title}" metadata (all ticks preserved) ✓`
        : `Metadata sync unavailable (${res.reason || 'fallback'}); local progress intact.`,
      res.ok ? 'success' : 'warning'
    );
  };

  const handleCheckResource = async (resItem) => {
    if (!resItem.url) {
      addToast?.('No URL saved yet (link_pending) — use Find Playlist or Replace Link', 'warning');
      return;
    }
    setCheckingResourceId(resItem.id);
    try {
      const check = await checkPublicResourceUrl(resItem.url);
      mutateState?.((draft) => {
        if (!Array.isArray(draft.learningResources)) {
          draft.learningResources = SEED_LEARNING_RESOURCES.map((r) => ({ ...r }));
        }
        const status =
          check.verificationStatus === 'verified'
            ? 'verified'
            : check.verificationStatus === 'broken' || check.verificationStatus === 'unreachable'
              ? 'broken'
              : resItem.verification?.status || 'seen_in_source';
        updateResourceVerificationInDraft(draft, resItem.id, {
          status,
          checkedAt: check.checkedAt || new Date().toISOString(),
          method: check.method || 'http_check',
          note: check.ok ? `HTTP ${check.httpStatus || 200} verified.` : check.error || 'Link check failed.'
        });
      });
      addToast?.(
        check.ok
          ? `Verified ${resItem.title} (HTTP ${check.httpStatus}) ✓`
          : check.error || `Marked ${resItem.title} status honestly`,
        check.ok ? 'success' : 'warning'
      );
    } finally {
      setCheckingResourceId(null);
    }
  };

  const handleRecheckAllLinks = async () => {
    const withUrls = learningResources.filter((r) => Boolean(r.url));
    if (withUrls.length === 0) return;
    setBatchChecking(true);
    try {
      const batchRes = await checkPublicResourceBatch(
        withUrls.map((r) => ({ id: r.id, url: r.url }))
      );
      if (batchRes.unavailable) {
        addToast?.(batchRes.error, 'warning');
        return;
      }
      const nowIso = new Date().toISOString();
      mutateState?.((draft) => {
        if (!Array.isArray(draft.learningResources)) {
          draft.learningResources = SEED_LEARNING_RESOURCES.map((r) => ({ ...r }));
        }
        for (const r of batchRes.results || []) {
          if (!r.id) continue;
          updateResourceVerificationInDraft(draft, r.id, {
            status: r.verificationStatus === 'verified' ? 'verified' : 'broken',
            checkedAt: r.checkedAt || nowIso,
            method: r.method || 'http_check',
            note: r.ok ? `HTTP ${r.httpStatus} verified.` : r.error || 'Link check failed.'
          });
        }
      });
      const brokenCount = (batchRes.results || []).filter((r) => r.verificationStatus === 'broken').length;
      addToast?.(
        `Checked ${batchRes.results?.length || 0} links (${brokenCount} broken) ✓`,
        brokenCount > 0 ? 'warning' : 'success'
      );
    } finally {
      setBatchChecking(false);
    }
  };

  const handleResolvePlaylistForResource = async (resItem) => {
    const query = `${resItem.creator || ''} ${resItem.title}`.trim();
    const res = await resolveYoutubePlaylistCandidates(query);
    if (!res.ok) {
      addToast?.(res.error || 'Resolver unavailable — use Find Playlist search link.', 'warning');
      return;
    }
    if (res.exactMatch) {
      mutateState?.((draft) => {
        updateResourceVerificationInDraft(draft, resItem.id, {
          url: res.exactMatch.url,
          status: 'verified',
          checkedAt: res.checkedAt || new Date().toISOString(),
          method: 'api_check',
          note: `Matched exact YouTube playlist "${res.exactMatch.title}".`
        });
      });
      addToast?.(`Resolved exact playlist for "${resItem.title}" ✓`, 'success');
    } else if (res.candidates?.length > 0) {
      setCandidateChoices({ resourceId: resItem.id, title: resItem.title, candidates: res.candidates });
    } else {
      addToast?.('No matching playlists returned; keeping link_pending and fallback search link.', 'info');
    }
  };

  const handleCaptureRedditJob = (e) => {
    e.preventDefault();
    if (!redditJobForm.company.trim() || !redditJobForm.title.trim() || !redditJobForm.postUrl.trim()) {
      addToast?.('Reddit post URL, Company, and Role title are required', 'warning');
      return;
    }
    const nowIso = new Date().toISOString();
    const storedJd = prepareJobDescriptionForStorage(redditJobForm.description, false);
    const elig = classifyJobEligibility(
      { title: redditJobForm.title, description: redditJobForm.description },
      state?.settings
    );
    const applyUrl = redditJobForm.applyUrl.trim();
    const postUrl = redditJobForm.postUrl.trim();

    const newJob = createJob({
      company: redditJobForm.company.trim(),
      title: redditJobForm.title.trim(),
      officialApplicationUrl: applyUrl || postUrl,
      canonicalJobUrl: postUrl,
      sourceUrl: postUrl,
      provider: 'reddit',
      subreddit: redditJobForm.subreddit,
      sourceType: 'manual_only',
      sourceIdentifier: `Reddit (${redditJobForm.subreddit})`,
      jobDescriptionCompressed: storedJd.compressed,
      jdTruncated: storedJd.truncated,
      eligibilityResult: elig.label,
      eligibilityDisplayLabel: elig.displayLabel,
      eligibilityExplanation: elig.explanation,
      verificationLevel: 'unverified',
      applicationStatus: 'Discovered',
      nowIso
    });

    let merged = false;
    mutateState?.((draft) => {
      if (!Array.isArray(draft.jobs)) draft.jobs = [];
      const match = findDuplicateMatch(newJob, draft.jobs);
      if (match && !match.uncertain) {
        const existing = match.match;
        const cid = existing.canonical_job_id || existing.id;
        const nextSources = [...(existing.sources || [])];
        if (!nextSources.some((s) => s.sourceUrl === postUrl)) {
          nextSources.push(
            createJobSource({
              canonical_job_id: cid,
              provider: 'reddit',
              subreddit: redditJobForm.subreddit,
              sourceClass: 'third_party',
              sourceType: 'manual_only',
              sourceUrl: postUrl,
              sourceStatus: 'unverified',
              discoveredAt: nowIso
            })
          );
        }
        existing.sources = nextSources;
        existing.officialApplicationUrl = pickPreferredApplyUrl(existing, newJob, nextSources);
        merged = true;
      } else {
        draft.jobs.unshift(newJob);
      }
    });

    setRedditJobForm({ subreddit: 'r/developersIndia', postUrl: '', company: '', title: '', applyUrl: '', description: '' });
    addToast?.(
      merged
        ? 'Linked Reddit lead onto existing canonical job (official apply URL preserved) ✓'
        : 'Captured Reddit job lead with unverified source provenance ✓',
      'success'
    );
  };

  const handleAddEvidenceThread = (e) => {
    e.preventDefault();
    if (!evidenceForm.resourceId || !evidenceForm.url.trim()) {
      addToast?.('Resource and Reddit thread URL are required', 'warning');
      return;
    }
    let updatedRes = null;
    mutateState?.((draft) => {
      if (!Array.isArray(draft.learningResources)) {
        draft.learningResources = SEED_LEARNING_RESOURCES.map((r) => ({ ...r }));
      }
      updatedRes = addEvidenceThreadToResourceInDraft(draft, evidenceForm.resourceId, {
        url: evidenceForm.url,
        note: evidenceForm.note
      });
    });
    setEvidenceForm((prev) => ({ ...prev, url: '', note: '' }));
    addToast?.(
      updatedRes?.provenance === 'community_validated'
        ? `Added evidence thread — "${updatedRes.title}" is now Community-validated (2+ threads) ✓`
        : 'Added evidence thread (2+ independent threads required before community_validated) ✓',
      'success'
    );
  };

  const handleAddInstagramResource = (e) => {
    e.preventDefault();
    if (!igForm.title.trim() || !igForm.url.trim()) {
      addToast?.('Title and Instagram post URL are required', 'warning');
      return;
    }
    const created = createLearningResource({
      subject: igForm.subject,
      kind: 'article',
      title: igForm.title.trim(),
      creator: 'Instagram (Manual Candidate)',
      url: igForm.url.trim(),
      provenance: 'candidate',
      evidence: [{ url: igForm.url.trim(), note: igForm.note.trim(), capturedAt: new Date().toISOString() }],
      verification: {
        status: 'seen_in_source',
        note: igForm.note.trim() || 'User-captured Instagram link (unscraped candidate).'
      },
      addedBy: 'user'
    });
    mutateState?.((draft) => {
      if (!Array.isArray(draft.learningResources)) {
        draft.learningResources = SEED_LEARNING_RESOURCES.map((r) => ({ ...r }));
      }
      draft.learningResources.unshift(created);
    });
    setIgForm({ title: '', subject: 'Web Development', url: '', note: '' });
    addToast?.('Added Instagram resource as unvalidated candidate ✓', 'success');
  };

  // Library's 5 user-recommended resources
  const userRecommendedLibrary = useMemo(
    () => learningResources.filter((r) => r.provenance === 'user_recommended'),
    [learningResources]
  );

  // Practice Hub platforms in exact order: NeetCode, LeetCode, HackerRank
  const practiceGroups = useMemo(
    () => [
      {
        platform: 'NeetCode',
        summary: 'Priority #1 — Blind 75, NeetCode 150, NeetCode 250, Roadmap & Python courses.',
        resources: learningResources.filter((r) => r.creator === 'NeetCode' && r.kind === 'practice_set'),
        progressText: `${dsaStats.totals.uniqueIndependentSolved}/${dsaStats.totals.uniqueProblems} canonical DSA problems independently solved`,
        importSheets: [
          {
            label: 'Import NeetCode 150 into DSA Tracker',
            action: () => {
              const items = [];
              for (const grp of neetcodeTopics) {
                for (const p of grp.problems) {
                  items.push({
                    id: p.id,
                    canonicalProblemId: p.id,
                    domain: 'dsa',
                    platform: 'LeetCode',
                    platformId: p.id,
                    title: p.title,
                    url: p.link,
                    difficulty: p.difficulty ? `${p.difficulty[0].toUpperCase()}${p.difficulty.slice(1)}` : 'Medium',
                    primaryPattern: p.pattern
                  });
                }
              }
              let res = { added: 0, preserved: 0 };
              mutateState?.((draft) => {
                res = mergeDsaProblemsNonDestructiveInDraft(draft, items);
              });
              addToast?.(`NeetCode 150: +${res.added} added, ${res.preserved} existing preserved ✓`, 'success');
            }
          }
        ]
      },
      {
        platform: 'LeetCode',
        summary: 'Priority #2 — Top Interview 150, LeetCode 75, Top SQL 50 (manual / export sync only; no scraping).',
        resources: learningResources.filter((r) => r.creator === 'LeetCode'),
        progressText: `DSA: ${dsaStats.totals.uniqueAttempted} attempted · SQL: ${sqlStats.totals.uniqueAttempted} attempted`,
        importSheets: [
          {
            label: 'Import Striver Sheet Subset into DSA Tracker',
            action: () => {
              const items = [];
              for (const grp of striverTopics || []) {
                for (const p of grp.problems || []) {
                  items.push({
                    id: p.id,
                    canonicalProblemId: p.id,
                    domain: 'dsa',
                    platform: 'TakeUForward',
                    platformId: p.id,
                    title: p.title,
                    url: p.sources?.lc || p.sources?.striver || p.sources?.gfg || '',
                    difficulty: p.difficulty ? `${p.difficulty[0].toUpperCase()}${p.difficulty.slice(1)}` : 'Medium',
                    primaryPattern: p.patterns?.[0] || 'Arrays & Hashing'
                  });
                }
              }
              let res = { added: 0, preserved: 0 };
              mutateState?.((draft) => {
                res = mergeDsaProblemsNonDestructiveInDraft(draft, items.slice(0, 50));
              });
              addToast?.(`Striver sheet: +${res.added} added, ${res.preserved} existing preserved ✓`, 'success');
            }
          }
        ]
      },
      {
        platform: 'HackerRank',
        summary: 'Priority #3 — Interview Preparation Kit, Python, C & SQL domains (manual capture only).',
        resources: learningResources.filter((r) => r.creator === 'HackerRank'),
        progressText: 'Practice links open HackerRank; log completion in DSA / SQL Mind Map.',
        importSheets: []
      }
    ],
    [learningResources, dsaStats, sqlStats, mutateState, addToast]
  );

  // Compute rolled-up playlist completion by subject
  const subjectProgressRollup = useMemo(() => {
    const map = {};
    for (const pl of playlists) {
      const subj = pl.channel || 'General';
      const p = computePlaylistProgress(pl.id, playlistVideos);
      if (!map[subj]) map[subj] = { done: 0, total: 0 };
      map[subj].done += p.completedCount;
      map[subj].total += p.total;
    }
    return map;
  }, [playlists, playlistVideos]);

  return (
    <div className="mvp-page" data-testid="view-learning-shell">
      <PageHeader
        gate="Skill Building & Roadmaps"
        title="Learning Roadmap & Playlist Progress"
        subtitle="Continue watching YouTube checklists with exact-video links, track 18 roadmap subjects, practice sheets, and verified resources."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                setEditingItem({
                  category: subjectFilter !== 'all' ? subjectFilter : 'Python fundamentals',
                  level: 'Beginner',
                  status: 'Not started'
                })
              }
              data-testid="add-learning-item-btn"
            >
              + Add Learning Item
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLoadStarterRoadmap}
              data-testid="load-starter-roadmap-btn"
            >
              Load Starter Roadmap ({LEARNING_SUBJECTS.length} Subjects)
            </button>
            {onNavigate && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('projects')}
                data-testid="learning-projects-shortcut"
              >
                Projects →
              </button>
            )}
          </div>
        }
      />

      {focusedTopic && (
        <StateBanner
          tone="info"
          title="Role-Prep Topic Selected"
          message={`Focused from job preparation checklist: "${focusedTopic}". Filtered matching roadmap track automatically where available.`}
          actionLabel="Create Learning Item"
          onAction={() =>
            setEditingItem({
              topic: focusedTopic,
              category: mapTopicKeyToSubject(focusedTopic) || 'Python fundamentals',
              level: 'Beginner',
              status: 'In progress'
            })
          }
          testId="focused-prep-topic"
        />
      )}

      {/* 5 CLEAN UNDERLINE TABS (Playlists is default landing view) */}
      <div className="ui-tabs" role="tablist" aria-label="Learning sections">
        <button
          type="button"
          className={`ui-tab ${subTab === 'playlists' ? 'active' : ''}`}
          onClick={() => setSubTab('playlists')}
          data-testid="learning-tab-playlists"
        >
          Playlists (To-do) ({playlists.length})
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'roadmap' ? 'active' : ''}`}
          onClick={() => setSubTab('roadmap')}
          data-testid="learning-tab-roadmap"
        >
          Roadmap ({learningItems.length})
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'practice' ? 'active' : ''}`}
          onClick={() => setSubTab('practice')}
          data-testid="learning-tab-practice"
        >
          Practice Hub
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'library' ? 'active' : ''}`}
          onClick={() => setSubTab('library')}
          data-testid="learning-tab-library"
        >
          Library &amp; Links ({learningResources.length})
        </button>
        <button
          type="button"
          className={`ui-tab ${subTab === 'community' ? 'active' : ''}`}
          onClick={() => setSubTab('community')}
          data-testid="learning-tab-community"
        >
          Community (Reddit)
        </button>
      </div>

      {/* Ambiguous YouTube Playlist Candidates Modal/Drawer */}
      {candidateChoices && (
        <div className="card" style={{ borderColor: 'var(--electric)' }} data-testid="playlist-candidates-picker">
          <div className="card-header-row">
            <strong>Choose Exact Playlist for &ldquo;{candidateChoices.title}&rdquo; (Never Guessed)</strong>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setCandidateChoices(null)}>
              Cancel
            </button>
          </div>
          <ul className="mvp-task-list" style={{ marginTop: '8px' }}>
            {candidateChoices.candidates.map((cand) => (
              <li key={cand.playlistId} className="mvp-action-row">
                <div>
                  <strong>{cand.title}</strong> ({cand.channel}) · <code>{cand.playlistId}</code>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  onClick={() => {
                    mutateState?.((draft) => {
                      updateResourceVerificationInDraft(draft, candidateChoices.resourceId, {
                        url: cand.url,
                        status: 'verified',
                        checkedAt: new Date().toISOString(),
                        method: 'api_check',
                        note: `User selected from YouTube API candidates (${cand.title}).`
                      });
                    });
                    setCandidateChoices(null);
                    addToast?.(`Selected "${cand.title}" ✓`, 'success');
                  }}
                >
                  Select This Playlist
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ADD / EDIT LEARNING ITEM */}
      {editingItem && (
        <form className="card" onSubmit={handleSaveLearningItem} data-testid="learning-item-form">
          <h3>{editingItem.id ? 'Edit Learning Item' : 'Add Learning Item'}</h3>
          <div className="mvp-form-grid">
            <label className="mvp-field">
              <span>Topic / Resource *</span>
              <input name="topic" defaultValue={editingItem.topic || ''} required />
            </label>
            <label className="mvp-field">
              <span>Subject / Category</span>
              <select name="category" defaultValue={editingItem.category || 'Python fundamentals'}>
                {LEARNING_SUBJECTS.map((sub) => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Level</span>
              <select name="level" defaultValue={editingItem.level || 'Beginner'}>
                {LEARNING_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Status</span>
              <select name="status" defaultValue={editingItem.status || 'Not started'}>
                {LEARNING_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Planned Minutes</span>
              <input name="plannedMinutes" type="number" min="0" defaultValue={editingItem.plannedMinutes || 60} />
            </label>
            <label className="mvp-field">
              <span>Actual Minutes</span>
              <input name="actualMinutes" type="number" min="0" defaultValue={editingItem.actualMinutes || 0} />
            </label>
            <label className="mvp-field">
              <span>Resource URL (optional)</span>
              <input name="resourceUrl" defaultValue={editingItem.resourceUrl || ''} />
            </label>
            <label className="mvp-field">
              <span>Next Action</span>
              <input name="nextAction" defaultValue={editingItem.nextAction || ''} placeholder="Specific next exercise..." />
            </label>
          </div>
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Notes &amp; Prerequisites</span>
            <textarea name="notes" rows={2} defaultValue={editingItem.notes || ''} />
          </label>
          <div className="mvp-action-row" style={{ marginTop: '10px' }}>
            <button type="submit" className="btn btn-primary btn-sm">Save Learning Item</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingItem(null)}>Cancel</button>
          </div>
        </form>
      )}

      {/* SUB-TAB 1 (DEFAULT): PLAYLISTS (TO-DO) */}
      {subTab === 'playlists' && (() => {
        const showDirectoryPanel = playlists.length === 0 || directoryExpanded;
        const activePlaylists = playlists
          .map((pl) => ({ pl, progress: computePlaylistProgress(pl.id, playlistVideos) }))
          .filter((x) => x.progress.percentage < 100 || playlists.length <= 3)
          .slice(0, 3);
        const effectiveExpandedId =
          expandedPlaylistId !== null
            ? expandedPlaylistId
            : playlists.length === 1
              ? playlists[0]?.id
              : null;

        return (
        <div className="mvp-stack">
          {/* CONTINUE LEARNING HERO (When >= 1 tracked playlist exists) */}
          {playlists.length > 0 && (
            <div className="card" data-testid="continue-learning-hero">
              <div className="card-header-row" style={{ marginBottom: '10px' }}>
                <div>
                  <h3 style={{ margin: 0 }}>Continue Learning</h3>
                  <p className="mvp-muted-note">
                    Resume your active playlists cleanly at the exact next video (`resourceId + videoId` persisted locally).
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setDirectoryExpanded((p) => !p)}
                  aria-expanded={showDirectoryPanel}
                  data-testid="toggle-playlist-directory-btn"
                >
                  {showDirectoryPanel ? 'Hide Import & Creators' : '+ Add Playlist / Creator Directory'}
                </button>
              </div>
              <div className="mvp-grid-2">
                {activePlaylists.map(({ pl, progress }) => {
                  const nextUrl = progress.nextUpVideo ? buildExactVideoUrl(progress.nextUpVideo, pl.url) : '';
                  return (
                    <div key={`hero-${pl.id}`} className="mvp-checkpoint-card" style={{ padding: '12px 14px' }}>
                      <div className="mvp-job-top">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <strong>{pl.title}</strong>
                          <div className="mvp-muted-note" style={{ fontSize: '12px', marginTop: '2px' }}>
                            {progress.completedCount} of {progress.total} videos completed ({progress.percentage}%)
                          </div>
                          <div className="mvp-muted-note" style={{ fontSize: '12px', marginTop: '2px' }}>
                            Next: <strong>{progress.nextUpVideo ? progress.nextUpVideo.title : 'Ready for next video'}</strong>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                          {nextUrl && (
                            <a className="btn btn-primary btn-xs" href={nextUrl} target="_blank" rel="noreferrer">
                              Resume Next ↗
                            </a>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => setExpandedPlaylistId(pl.id)}
                          >
                            Checklist
                          </button>
                        </div>
                      </div>
                      <div style={{ marginTop: '8px', height: '5px', background: 'var(--bg1)', borderRadius: '4px', overflow: 'hidden' }}>
                        <div style={{ width: `${progress.percentage}%`, height: '100%', background: 'var(--electric)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showDirectoryPanel && (
          <div className="mvp-stack">
          <div className="card">
            <div className="mvp-banner mvp-banner-info" style={{ marginBottom: '12px' }}>
              <div>
                <strong>Honest Progress Policy:</strong> Public playlist imports use YouTube Data API v3 on the server (API key never exposed in browser). We <strong>never</strong> read private YouTube watch history — ticks are stored manually by <code>resourceId + videoId</code> and survive refreshes &amp; re-imports.
              </div>
            </div>

            <form onSubmit={handleImportPlaylist} className="mvp-form-grid" data-testid="playlist-import-form">
              <label className="mvp-field">
                <span>Public YouTube Playlist URL *</span>
                <input
                  value={playlistUrlInput}
                  onChange={(e) => setPlaylistUrlInput(e.target.value)}
                  placeholder="https://www.youtube.com/playlist?list=..."
                  data-testid="playlist-url-input"
                />
              </label>
              <label className="mvp-field">
                <span>Title Override (optional / manual mode)</span>
                <input
                  value={playlistTitleInput}
                  onChange={(e) => setPlaylistTitleInput(e.target.value)}
                  placeholder="e.g. Neso Academy C Playlist"
                  data-testid="playlist-title-input"
                />
              </label>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={importingPlaylist}>
                  {importingPlaylist ? 'Fetching Metadata...' : '+ Add / Import Playlist'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  data-testid="load-curated-playlists-btn"
                  onClick={() => {
                    const curated = learningResources.filter(
                      (r) => r.kind === 'youtube_playlist' && r.url && r.url.includes('youtube.com/playlist?list=')
                    );
                    let count = 0;
                    mutateState?.((draft) => {
                      for (const r of curated) {
                        upsertPlaylistAndMergeVideosInDraft(draft, {
                          playlistMeta: { url: r.url, title: r.title, channel: r.subject },
                          videos: [],
                          syncStatus: 'manual_only',
                          sourceError: null
                        });
                        count += 1;
                      }
                    });
                    addToast?.(
                      `Loaded ${count} creator playlist(s) with verified IDs — resolve remaining pending playlists below ✓`,
                      'success'
                    );
                  }}
                >
                  Load Seeded Playlists ({learningResources.filter((r) => r.kind === 'youtube_playlist' && r.url?.includes('playlist?list=')).length})
                </button>
              </div>
            </form>

            {/* Padho with Pratyush Saved Playlist Quick Paste (Section 17.4-D) */}
            <form onSubmit={handleSavePadhoPlaylist} className="mvp-inline-form" style={{ marginTop: '10px' }} data-testid="padho-playlist-form">
              <strong style={{ fontSize: '12px' }}>Padho with Pratyush (AI/ML):</strong>
              <input
                value={padhoUrlInput}
                onChange={(e) => setPadhoUrlInput(e.target.value)}
                placeholder="Paste your saved Padho with Pratyush playlist URL..."
                data-testid="padho-url-input"
              />
              <button type="submit" className="btn btn-ghost btn-xs">Save &amp; Import Saved Playlist</button>
            </form>
          </div>

          {/* Creator Playlists Directory (Striver, Love Babbar, CodeWithHarry, Hitesh Choudhary, Gaurav Sen, Padho with Pratyush) */}
          <div className="card" data-testid="creator-playlists-directory">
            <h3 style={{ margin: '0 0 8px 0' }}>Your Named Creator Playlists (Subject-Matched)</h3>
            <p className="mvp-muted-note">
              HTML/CSS/JS → CodeWithHarry · React &amp; Backend → Hitesh Choudhary · DSA → Striver &amp; Love Babbar · System Design → Gaurav Sen · AI/ML → Padho with Pratyush.
            </p>
            <div className="mvp-stack" style={{ marginTop: '8px' }}>
              {learningResources
                .filter((r) => r.kind === 'youtube_playlist' && r.provenance === 'user_named')
                .map((res) => {
                  const vStatus = res.verification?.status || 'link_pending';
                  return (
                    <div key={res.id} className="mvp-checkpoint-card" style={{ padding: '8px 10px' }} data-testid={`creator-playlist-${res.id}`}>
                      <div className="mvp-job-top">
                        <div>
                          <strong>{res.title}</strong>{' '}
                          <span className="mvp-badge mvp-badge-neutral">{res.subject}</span>{' '}
                          <span className="mvp-badge mvp-badge-neutral">{res.creator}</span>{' '}
                          <span className={`mvp-badge mvp-badge-${VERIFICATION_BADGE[vStatus] || 'neutral'}`}>
                            {VERIFICATION_LABELS[vStatus] || vStatus}
                          </span>
                          {res.verification?.note && (
                            <div className="mvp-muted-note" style={{ fontSize: '11px' }}>{res.verification.note}</div>
                          )}
                        </div>
                        <div className="mvp-job-actions">
                          {res.url ? (
                            <>
                              <a className="btn btn-ghost btn-xs" href={res.url} target="_blank" rel="noreferrer">
                                Open Playlist ↗
                              </a>
                              <button
                                type="button"
                                className="btn btn-primary btn-xs"
                                onClick={() => handleImportPlaylistUrl(res.url, res.title, res.subject)}
                              >
                                Track as To-Do
                              </button>
                            </>
                          ) : (
                            <>
                              {res.fallbackSearchUrl && (
                                <a className="btn btn-ghost btn-xs" href={res.fallbackSearchUrl} target="_blank" rel="noreferrer">
                                  Find Playlist ↗
                                </a>
                              )}
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => handleResolvePlaylistForResource(res)}
                              >
                                Resolve via API
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
          </div>
          )}

          {undoSnapshot && (
            <div className="mvp-banner mvp-banner-info" data-testid="playlist-undo-banner">
              <span>Marked {undoSnapshot.items.length} video(s) as Done.</span>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={() => {
                  mutateState?.((draft) => {
                    restorePlaylistBatchUndoInDraft(draft, undoSnapshot.items);
                  });
                  setUndoSnapshot(null);
                  addToast?.('Undid bulk tick ✓', 'success');
                }}
                data-testid="playlist-undo-btn"
              >
                Undo Bulk Tick
              </button>
            </div>
          )}

          {playlists.length === 0 ? (
            <EmptyState
              title="No active playlist to-do lists yet"
              description="Paste a public YouTube playlist URL above or click 'Track as To-Do' on any creator playlist."
            />
          ) : (
            playlists.map((pl) => {
              const progress = computePlaylistProgress(pl.id, playlistVideos);
              const isPlaylistExpanded = effectiveExpandedId === pl.id;
              const hideDone = Boolean(hideCompletedMap[pl.id]);
              const vSearch = (videoSearchMap[pl.id] || '').trim().toLowerCase();
              const vFilter = videoFilterMap[pl.id] || 'all';
              const vSort = videoSortMap[pl.id] || 'order';

              let visibleVideos = [...progress.videos];
              if (hideDone) visibleVideos = visibleVideos.filter((v) => !v.completed);
              if (vFilter === 'not_done') visibleVideos = visibleVideos.filter((v) => !v.completed);
              else if (vFilter === 'in_progress') visibleVideos = visibleVideos.filter((v) => v.status === 'in_progress');
              else if (vFilter === 'needs_revision') visibleVideos = visibleVideos.filter((v) => v.uiStatus === 'needs_revision');
              if (vSearch) {
                visibleVideos = visibleVideos.filter((v) => (v.title || '').toLowerCase().includes(vSearch));
              }
              if (vSort === 'title') {
                visibleVideos.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
              }

              const resumeVideo = progress.nextUpVideo;
              const resumeUrl = resumeVideo ? buildExactVideoUrl(resumeVideo, pl.url) : '';

              return (
                <div key={pl.id} className="card" data-testid={`playlist-card-${pl.id}`}>
                  <div className="card-header-row">
                    <div>
                      <div className="mvp-job-title-row">
                        <strong>{pl.title}</strong>
                        <span className={`mvp-badge mvp-badge-${pl.syncStatus === 'synced' ? 'likely_eligible' : 'warn'}`}>
                          {pl.syncStatus}
                        </span>
                        <span className="mvp-badge mvp-badge-neutral" data-testid={`playlist-progress-${pl.id}`}>
                          {progress.completedCount} / {progress.total} videos done ({progress.percentage}%)
                        </span>
                      </div>
                      <div className="mvp-muted-note">
                        {pl.channel ? `${pl.channel} · ` : ''}
                        Next up:{' '}
                        <strong>
                          {resumeVideo ? resumeVideo.title : progress.total > 0 ? 'All tracked videos completed!' : 'No videos added yet'}
                        </strong>
                      </div>
                      {pl.sourceError && (
                        <div className="mvp-muted-note" style={{ color: '#fbbf24' }}>
                          Manual fallback active: {pl.sourceError}
                        </div>
                      )}
                    </div>
                    <div className="mvp-job-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => setExpandedPlaylistId(isPlaylistExpanded ? '__none__' : pl.id)}
                        aria-expanded={isPlaylistExpanded}
                      >
                        {isPlaylistExpanded ? 'Collapse Videos' : `Expand Checklist (${progress.total})`}
                      </button>
                      {resumeUrl && (
                        <a className="btn btn-primary btn-xs" href={resumeUrl} target="_blank" rel="noreferrer" data-testid={`playlist-resume-${pl.id}`}>
                          Resume Next ↗
                        </a>
                      )}
                      {pl.url && (
                        <a className="btn btn-ghost btn-xs" href={pl.url} target="_blank" rel="noreferrer">
                          Open Playlist ↗
                        </a>
                      )}
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleResyncPlaylist(pl)}>
                        Re-sync Metadata
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div
                    style={{
                      marginTop: '8px',
                      height: '6px',
                      background: 'var(--bg1)',
                      borderRadius: '4px',
                      overflow: 'hidden'
                    }}
                    aria-label={`Progress ${progress.percentage}%`}
                  >
                    <div
                      style={{
                        width: `${progress.percentage}%`,
                        height: '100%',
                        background: 'var(--electric)',
                        transition: 'width 0.2s ease'
                      }}
                    />
                  </div>

                  {isPlaylistExpanded && (
                  <>
                  {/* Filters, Search, Sort & Hide Completed */}
                  <div className="mvp-filters-row" style={{ marginTop: '8px' }}>
                    <input
                      type="search"
                      placeholder="Filter videos..."
                      value={videoSearchMap[pl.id] || ''}
                      onChange={(e) => setVideoSearchMap((p) => ({ ...p, [pl.id]: e.target.value }))}
                    />
                    <select
                      value={vFilter}
                      onChange={(e) => setVideoFilterMap((p) => ({ ...p, [pl.id]: e.target.value }))}
                    >
                      <option value="all">All ({progress.total})</option>
                      <option value="not_done">Not Done</option>
                      <option value="in_progress">In Progress</option>
                      <option value="needs_revision">Needs Revision</option>
                    </select>
                    <select
                      value={vSort}
                      onChange={(e) => setVideoSortMap((p) => ({ ...p, [pl.id]: e.target.value }))}
                    >
                      <option value="order">Playlist Order</option>
                      <option value="title">Title A–Z</option>
                    </select>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                      <input
                        type="checkbox"
                        checked={hideDone}
                        onChange={(e) => setHideCompletedMap((p) => ({ ...p, [pl.id]: e.target.checked }))}
                      />
                      <span>Hide completed</span>
                    </label>
                  </div>

                  {/* Manual add video fallback */}
                  <form
                    className="mvp-inline-form"
                    style={{ marginTop: '8px' }}
                    data-testid={`manual-video-form-${pl.id}`}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = e.target;
                      const vTitle = f.vTitle.value.trim();
                      if (!vTitle) return;
                      mutateState?.((draft) => {
                        addManualVideoToPlaylistInDraft(draft, pl.id, {
                          title: vTitle,
                          url: f.vUrl.value.trim(),
                          duration: f.vDuration.value.trim()
                        });
                      });
                      f.reset();
                      addToast?.(`Added video "${vTitle}" locally ✓`, 'success');
                    }}
                  >
                    <input name="vTitle" placeholder="Add manual video title..." />
                    <input name="vUrl" placeholder="Video URL (optional)" />
                    <input name="vDuration" placeholder="Duration (e.g. 18:30)" style={{ width: '130px' }} />
                    <button type="submit" className="btn btn-ghost btn-xs">+ Add Video Manually</button>
                  </form>

                  {visibleVideos.length > 0 && (
                    <ul className="mvp-task-list" style={{ marginTop: '10px' }}>
                      {visibleVideos.map((v, idx) => {
                        const exactVideoHref = buildExactVideoUrl(v, pl.url);
                        const currentStatus = v.completed ? 'done' : v.uiStatus || v.status || 'not_started';
                        return (
                          <li
                            key={v.id}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '4px',
                              opacity: v.completed ? 0.65 : 1,
                              borderBottom: '1px solid var(--border)',
                              paddingBottom: '6px'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <div className="mvp-check-row" style={{ flex: 1 }}>
                                <input
                                  type="checkbox"
                                  checked={Boolean(v.completed)}
                                  aria-label={`Mark ${v.title} done`}
                                  onChange={(e) => {
                                    const nextDone = e.target.checked;
                                    mutateState?.((draft) => {
                                      setPlaylistVideoStatusInDraft(draft, v.id, {
                                        status: nextDone ? 'done' : 'not_started',
                                        resourceId: pl.id
                                      });
                                    });
                                  }}
                                  data-testid={`video-checkbox-${v.id}`}
                                />
                                <span>
                                  {idx + 1}.{' '}
                                  {exactVideoHref ? (
                                    <a href={exactVideoHref} target="_blank" rel="noreferrer" data-testid={`video-link-${v.id}`}>
                                      {v.title} ↗
                                    </a>
                                  ) : (
                                    <span>{v.title}</span>
                                  )}
                                  {v.duration ? ` (${v.duration})` : ''}
                                  {v.unavailable ? ' [No longer in playlist — history preserved]' : ''}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <select
                                  aria-label={`Status for ${v.title}`}
                                  value={currentStatus}
                                  onChange={(e) => {
                                    const st = e.target.value;
                                    mutateState?.((draft) => {
                                      setPlaylistVideoStatusInDraft(draft, v.id, {
                                        status: st,
                                        resourceId: pl.id
                                      });
                                    });
                                  }}
                                >
                                  <option value="not_started">Not started</option>
                                  <option value="in_progress">In progress</option>
                                  <option value="done">Done</option>
                                  <option value="skipped">Skipped</option>
                                  <option value="needs_revision">Needs revision</option>
                                </select>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  onClick={() => {
                                    let snap = [];
                                    mutateState?.((draft) => {
                                      snap = markPlaylistUpToVideoInDraft(draft, pl.id, v.id);
                                    });
                                    setUndoSnapshot({ playlistId: pl.id, items: snap });
                                  }}
                                  data-testid={`mark-up-to-${v.id}`}
                                >
                                  Mark all up to here
                                </button>
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '6px', paddingLeft: '22px', flexWrap: 'wrap' }}>
                              <input
                                style={{ flex: 1, minWidth: '160px', fontSize: '11px' }}
                                placeholder="Video note (what was confusing / to revisit)..."
                                defaultValue={v.notes || ''}
                                onBlur={(e) => {
                                  const nextNote = e.target.value;
                                  if (nextNote !== (v.notes || '')) {
                                    mutateState?.((draft) => {
                                      setPlaylistVideoStatusInDraft(draft, v.id, {
                                        status: currentStatus,
                                        notes: nextNote,
                                        resourceId: pl.id
                                      });
                                    });
                                  }
                                }}
                              />
                              <input
                                style={{ width: '130px', fontSize: '11px' }}
                                placeholder="Section (e.g. Graphs)"
                                defaultValue={v.section || ''}
                                onBlur={(e) => {
                                  const nextSec = e.target.value;
                                  if (nextSec !== (v.section || '')) {
                                    mutateState?.((draft) => {
                                      setPlaylistVideoStatusInDraft(draft, v.id, {
                                        status: currentStatus,
                                        section: nextSec,
                                        resourceId: pl.id
                                      });
                                    });
                                  }
                                }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  </>
                  )}
                </div>
              );
            })
          )}
        </div>
        );
      })()}

      {/* SUB-TAB 2: ROADMAP (EVERY SUBJECT & TOPIC WITH HYPERLINKS) */}
      {subTab === 'roadmap' && (
        <div className="card">
          <div className="card-header-row">
            <div>
              <h3>Beginner-First Multi-Subject Roadmap ({LEARNING_SUBJECTS.length} Subjects)</h3>
              <p className="mvp-muted-note">
                Every subject and topic carries Learn &amp; Practice hyperlinks from the single Resource Registry. Candidate resources remain labelled &ldquo;Suggested — not yet validated&rdquo; until supported by 2+ Reddit threads.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '12px', display: 'flex', gap: '4px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={linkAppliedToAiMl}
                  onChange={(e) => setLinkAppliedToAiMl(e.target.checked)}
                />
                <span>Link Applied ML &amp; AI/ML Engineering views</span>
              </label>
              <select value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
                <option value="all">All {LEARNING_SUBJECTS.length} Subjects ({learningItems.length})</option>
                {LEARNING_SUBJECTS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub} ({learningItems.filter((i) => i.category === sub).length})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <EmptyState
              title="No learning items in this subject yet"
              description={`Click 'Load Starter Roadmap (${LEARNING_SUBJECTS.length} Subjects)' or add a custom topic.`}
              actionLabel="Load Starter Roadmap"
              onAction={handleLoadStarterRoadmap}
            />
          ) : (
            <div className="mvp-stack" style={{ marginTop: '10px' }}>
              {filteredItems.map((item) => {
                const subjResources = learningResources.filter(
                  (r) =>
                    (Array.isArray(item.resourceIds) && item.resourceIds.includes(r.id)) ||
                    r.subject === item.category
                );
                const learnLinks = subjResources.filter((r) => r.kind !== 'practice_set' && r.kind !== 'sheet');
                const practiceLinks = subjResources.filter((r) => r.kind === 'practice_set' || r.kind === 'sheet');
                const evidenceThreads = subjResources.flatMap((r) => r.evidence || []);
                const plRollup = subjectProgressRollup[item.category];

                return (
                  <div key={item.id} className="mvp-checkpoint-card" data-testid={`learning-item-${item.id}`}>
                    <div className="mvp-job-top">
                      <div style={{ flex: 1 }}>
                        <div className="mvp-job-title-row">
                          <strong>{item.topic}</strong>
                          <span className="mvp-badge mvp-badge-neutral">{item.category}</span>
                          <span className="mvp-badge mvp-badge-neutral">{item.level}</span>
                          <span
                            className={`mvp-badge mvp-badge-${
                              item.status === 'Completed'
                                ? 'likely_eligible'
                                : item.status === 'Needs revision'
                                  ? 'warn'
                                  : 'neutral'
                            }`}
                          >
                            {item.status}
                          </span>
                          {plRollup && plRollup.total > 0 && (
                            <span className="mvp-badge mvp-badge-ahead">
                              Playlists: {plRollup.done}/{plRollup.total} videos
                            </span>
                          )}
                        </div>
                        <div className="mvp-muted-note">
                          Time: {item.actualMinutes || 0}m / {item.plannedMinutes || 0}m planned
                          {item.nextAction ? ` · Next: ${item.nextAction}` : ''}
                        </div>
                        {item.notes && <div className="mvp-muted-note">{item.notes}</div>}

                        {/* Learn & Practice Hyperlinks */}
                        <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                          <div>
                            <strong>Learn:</strong>{' '}
                            {learnLinks.length > 0 ? (
                              learnLinks.map((r) => (
                                <span key={r.id} style={{ marginRight: '8px' }}>
                                  <a href={r.url || r.fallbackSearchUrl} target="_blank" rel="noreferrer">
                                    {r.title} ↗
                                  </a>{' '}
                                  {r.provenance === 'candidate' && (
                                    <span className="mvp-badge mvp-badge-warn" style={{ fontSize: '10px' }}>
                                      Suggested — not yet validated
                                    </span>
                                  )}
                                </span>
                              ))
                            ) : (
                              <button
                                type="button"
                                className="mvp-link-btn"
                                onClick={() => setSubTab('library')}
                              >
                                None yet — add one in Library
                              </button>
                            )}
                          </div>
                          <div>
                            <strong>Practice:</strong>{' '}
                            {practiceLinks.length > 0 ? (
                              practiceLinks.map((r) => (
                                <span key={r.id} style={{ marginRight: '8px' }}>
                                  <a href={r.url || r.fallbackSearchUrl} target="_blank" rel="noreferrer">
                                    {r.title} ↗
                                  </a>
                                </span>
                              ))
                            ) : (
                              <button
                                type="button"
                                className="mvp-link-btn"
                                onClick={() =>
                                  item.category === 'Web Development' || item.category === 'Backend & APIs' || item.category === 'AI/ML Engineering' || item.category === 'Applied ML'
                                    ? onNavigate?.('projects')
                                    : setSubTab('practice')
                                }
                              >
                                {item.category === 'Web Development' || item.category === 'Backend & APIs' || item.category === 'AI/ML Engineering' || item.category === 'Applied ML'
                                  ? 'Build in Projects tab ↗'
                                  : 'Open Practice Hub / Add link'}
                              </button>
                            )}
                          </div>
                          {evidenceThreads.length > 0 && (
                            <div>
                              <strong>Community evidence:</strong> Recommended in {evidenceThreads.length} thread(s){' '}
                              {evidenceThreads.map((ev, idx) => (
                                <a key={ev.url} href={ev.url} target="_blank" rel="noreferrer" style={{ marginLeft: '6px' }}>
                                  [Thread {idx + 1} ↗]
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="mvp-job-actions">
                        <select
                          aria-label={`Status for ${item.topic}`}
                          value={item.status}
                          onChange={(e) => {
                            const next = e.target.value;
                            mutateState?.((draft) => {
                              const target = (draft.learningItems || []).find((x) => x.id === item.id);
                              if (target) target.status = next;
                            });
                          }}
                        >
                          {LEARNING_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                        <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditingItem(item)}>
                          Edit
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: PRACTICE HUB (NeetCode, LeetCode, HackerRank in exact order) */}
      {subTab === 'practice' && (
        <div className="mvp-stack" data-testid="practice-hub-panel">
          <div className="card">
            <h3 style={{ margin: '0 0 6px 0' }}>Practice Hub — NeetCode, LeetCode &amp; HackerRank</h3>
            <p className="mvp-muted-note">
              Progress below is derived directly from your canonical DSA &amp; SQL records (zero duplicate checklists). Clicking any sheet or study plan opens the platform; logging solves updates the Mind Maps.
            </p>
          </div>
          {practiceGroups.map((grp) => (
            <div key={grp.platform} className="card" data-testid={`practice-group-${grp.platform.toLowerCase()}`}>
              <div className="card-header-row">
                <div>
                  <h3 style={{ margin: 0 }}>{grp.platform}</h3>
                  <p className="mvp-muted-note">{grp.summary}</p>
                  <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                    <strong>Canonical Progress:</strong> {grp.progressText}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {grp.importSheets.map((imp) => (
                    <button key={imp.label} type="button" className="btn btn-primary btn-xs" onClick={imp.action}>
                      {imp.label}
                    </button>
                  ))}
                  {onNavigate && (
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate('dsa')}>
                      Open DSA / SQL Mind Map
                    </button>
                  )}
                </div>
              </div>
              <ul className="mvp-task-list" style={{ marginTop: '10px' }}>
                {grp.resources.map((res) => (
                  <li key={res.id} className="mvp-action-row">
                    <div>
                      <strong>{res.title}</strong>{' '}
                      <span className="mvp-badge mvp-badge-neutral">{res.subject}</span>{' '}
                      <span className={`mvp-badge mvp-badge-${VERIFICATION_BADGE[res.verification?.status] || 'neutral'}`}>
                        {VERIFICATION_LABELS[res.verification?.status] || res.verification?.status}
                      </span>
                    </div>
                    <a className="btn btn-ghost btn-xs" href={res.url} target="_blank" rel="noreferrer">
                      Open Study Plan ↗
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* SUB-TAB 4: LIBRARY & LINK VERIFICATION REGISTRY */}
      {subTab === 'library' && (
        <div className="mvp-stack" data-testid="resource-catalogue-card">
          <div className="card">
            <h3 style={{ margin: '0 0 6px 0' }}>Recommended Learning Library (Core 5)</h3>
            <p className="mvp-muted-note">
              Your explicitly recommended courses and sheets: NeetCode Python courses, Neso Academy C courses, and Striver&apos;s A-to-Z DSA Sheet.
            </p>
            <div className="mvp-stack" style={{ marginTop: '8px' }}>
              {userRecommendedLibrary.map((res) => (
                <div key={res.id} className="mvp-checkpoint-card" data-testid={`library-rec-${res.id}`}>
                  <div className="mvp-job-top">
                    <div>
                      <strong>{res.title}</strong> ({res.creator}) ·{' '}
                      <span className="mvp-badge mvp-badge-neutral">{res.subject}</span>{' '}
                      <span className={`mvp-badge mvp-badge-${VERIFICATION_BADGE[res.verification?.status] || 'neutral'}`}>
                        {VERIFICATION_LABELS[res.verification?.status] || res.verification?.status}
                      </span>
                    </div>
                    <a className="btn btn-ghost btn-xs" href={res.url || res.fallbackSearchUrl} target="_blank" rel="noreferrer">
                      {res.url ? 'Open Resource ↗' : 'Find Resource ↗'}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header-row">
              <div>
                <h3 style={{ margin: 0 }}>Full Resource Registry &amp; Link Verification</h3>
                <p className="mvp-muted-note">
                  Single source of truth for all hyperlinks. Nothing is shown as Verified without a recorded check date and method.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                disabled={batchChecking}
                onClick={handleRecheckAllLinks}
                data-testid="recheck-all-links-btn"
              >
                {batchChecking ? 'Checking Links...' : 'Re-check All Links'}
              </button>
            </div>

            <div className="mvp-table-wrap" style={{ marginTop: '10px' }}>
              <table className="mvp-table">
                <thead>
                  <tr>
                    <th>Resource &amp; Provenance</th>
                    <th>Subject / Level</th>
                    <th>Verification Status</th>
                    <th>Last Checked</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {learningResources.map((res) => {
                    const status = res.verification?.status || 'link_pending';
                    return (
                      <tr key={res.id} data-testid={`resource-row-${res.id}`}>
                        <td>
                          <strong>{res.title}</strong>
                          <div className="mvp-muted-note" style={{ fontSize: '11px' }}>
                            {res.creator ? `${res.creator} · ` : ''}
                            <span className={`mvp-badge mvp-badge-${res.provenance === 'candidate' ? 'warn' : 'neutral'}`}>
                              {PROVENANCE_LABELS[res.provenance] || res.provenance}
                            </span>
                          </div>
                          <div className="mvp-muted-note" style={{ fontSize: '11px' }}>
                            {res.url || 'No URL recorded yet (link_pending)'}
                          </div>
                          {replacingResourceId === res.id && (
                            <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                              <input
                                value={replaceUrlDraft}
                                onChange={(e) => setReplaceUrlDraft(e.target.value)}
                                placeholder="Paste updated https:// URL..."
                              />
                              <button
                                type="button"
                                className="btn btn-primary btn-xs"
                                onClick={() => {
                                  mutateState?.((draft) => {
                                    updateResourceVerificationInDraft(draft, res.id, {
                                      url: replaceUrlDraft.trim(),
                                      status: 'seen_in_source',
                                      method: 'manual_user_check',
                                      checkedAt: new Date().toISOString(),
                                      note: 'URL replaced by user.'
                                    });
                                  });
                                  setReplacingResourceId(null);
                                  setReplaceUrlDraft('');
                                }}
                              >
                                Save URL
                              </button>
                            </div>
                          )}
                        </td>
                        <td>{res.subject} · {res.level || 'Beginner'}</td>
                        <td>
                          <span className={`mvp-badge mvp-badge-${VERIFICATION_BADGE[status] || 'neutral'}`}>
                            {status}
                          </span>
                          {res.verification?.note && (
                            <div className="mvp-muted-note" style={{ fontSize: '11px' }}>{res.verification.note}</div>
                          )}
                        </td>
                        <td style={{ fontSize: '11px' }}>
                          {res.verification?.checkedAt ? res.verification.checkedAt.slice(0, 16).replace('T', ' ') : 'Never'}
                          {res.verification?.method ? ` (${res.verification.method})` : ''}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {res.url ? (
                              <>
                                <a className="btn btn-ghost btn-xs" href={res.url} target="_blank" rel="noreferrer">
                                  Open ↗
                                </a>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  disabled={checkingResourceId === res.id}
                                  onClick={() => handleCheckResource(res)}
                                >
                                  {checkingResourceId === res.id ? '...' : 'Check Link'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  onClick={() => {
                                    mutateState?.((draft) => {
                                      if (!Array.isArray(draft.learningResources)) {
                                        draft.learningResources = SEED_LEARNING_RESOURCES.map((r) => ({ ...r }));
                                      }
                                      updateResourceVerificationInDraft(draft, res.id, {
                                        status: 'verified',
                                        checkedAt: new Date().toISOString(),
                                        method: 'manual_user_check',
                                        note: 'Confirmed working manually by user.'
                                      });
                                    });
                                    addToast?.(`Marked "${res.title}" verified ✓`, 'success');
                                  }}
                                >
                                  Confirm Working
                                </button>
                              </>
                            ) : (
                              res.fallbackSearchUrl && (
                                <a className="btn btn-ghost btn-xs" href={res.fallbackSearchUrl} target="_blank" rel="noreferrer">
                                  Find Playlist ↗
                                </a>
                              )
                            )}
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => {
                                setReplacingResourceId(replacingResourceId === res.id ? null : res.id);
                                setReplaceUrlDraft(res.url || '');
                              }}
                            >
                              Replace Link
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: COMMUNITY (REDDIT & MANUAL INSTAGRAM) */}
      {subTab === 'community' && (
        <div className="mvp-stack" data-testid="community-panel">
          <div className="card">
            <h3 style={{ margin: '0 0 6px 0' }}>Reddit Community Sources (Jobs &amp; Resource Validation)</h3>
            <p className="mvp-muted-note">
              Link-out &amp; manual capture only (zero scraping or logged-in Reddit automation). Candidate resources become &ldquo;Community-validated&rdquo; only after 2+ independent threads are attached.
            </p>
            <div className="mvp-form-grid" style={{ marginTop: '10px' }}>
              {REDDIT_SOURCES.map((sub) => (
                <div key={sub.slug} className="mvp-checkpoint-card" data-testid={`reddit-card-${sub.slug}`}>
                  <div className="mvp-job-title-row">
                    <strong>{sub.name}</strong>
                    <span className="mvp-badge mvp-badge-neutral">{sub.badge}</span>
                  </div>
                  <div className="mvp-muted-note" style={{ marginTop: '4px' }}>{sub.role}</div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                    <a className="btn btn-primary btn-xs" href={sub.url} target="_blank" rel="noreferrer">
                      Open {sub.name} ↗
                    </a>
                    {sub.searches.map((s) => (
                      <a
                        key={s.label}
                        className="btn btn-ghost btn-xs"
                        href={`https://www.reddit.com/r/${sub.slug}/search/?q=${encodeURIComponent(s.q)}&restrict_sr=1&sort=new`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {s.label} ↗
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Capture Reddit Post as Job */}
          <form className="card" onSubmit={handleCaptureRedditJob} data-testid="reddit-job-capture-form">
            <h3 style={{ margin: '0 0 8px 0' }}>Capture Reddit Post as Canonical Job (Default: Unverified)</h3>
            <div className="mvp-form-grid">
              <label className="mvp-field">
                <span>Subreddit</span>
                <select
                  value={redditJobForm.subreddit}
                  onChange={(e) => setRedditJobForm((p) => ({ ...p, subreddit: e.target.value }))}
                >
                  {REDDIT_SOURCES.map((s) => (
                    <option key={s.slug} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </label>
              <label className="mvp-field">
                <span>Reddit Post URL *</span>
                <input
                  type="url"
                  required
                  value={redditJobForm.postUrl}
                  onChange={(e) => setRedditJobForm((p) => ({ ...p, postUrl: e.target.value }))}
                  placeholder="https://www.reddit.com/r/developersIndia/comments/..."
                  data-testid="reddit-post-url-input"
                />
              </label>
              <label className="mvp-field">
                <span>Company *</span>
                <input
                  required
                  value={redditJobForm.company}
                  onChange={(e) => setRedditJobForm((p) => ({ ...p, company: e.target.value }))}
                  placeholder="e.g. Razorpay"
                  data-testid="reddit-job-company-input"
                />
              </label>
              <label className="mvp-field">
                <span>Role Title *</span>
                <input
                  required
                  value={redditJobForm.title}
                  onChange={(e) => setRedditJobForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Backend Engineer"
                  data-testid="reddit-job-title-input"
                />
              </label>
              <label className="mvp-field">
                <span>Official Apply URL (optional, preferred if known)</span>
                <input
                  type="url"
                  value={redditJobForm.applyUrl}
                  onChange={(e) => setRedditJobForm((p) => ({ ...p, applyUrl: e.target.value }))}
                  placeholder="https://boards.greenhouse.io/..."
                />
              </label>
              <label className="mvp-field">
                <span>Post / JD Summary</span>
                <input
                  value={redditJobForm.description}
                  onChange={(e) => setRedditJobForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="2027 grad / Python / referral details..."
                />
              </label>
            </div>
            <button type="submit" className="btn btn-primary btn-xs" style={{ marginTop: '10px' }} data-testid="reddit-job-submit-btn">
              Capture Job from Reddit
            </button>
          </form>

          {/* Add Evidence Thread to Resource */}
          <form className="card" onSubmit={handleAddEvidenceThread} data-testid="reddit-evidence-form">
            <h3 style={{ margin: '0 0 8px 0' }}>Add Reddit Evidence Thread to Learning Resource</h3>
            <div className="mvp-form-grid">
              <label className="mvp-field">
                <span>Target Resource</span>
                <select
                  value={evidenceForm.resourceId}
                  onChange={(e) => setEvidenceForm((p) => ({ ...p, resourceId: e.target.value }))}
                >
                  {learningResources.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.subject}: {r.title} ({(r.evidence || []).length} threads)
                    </option>
                  ))}
                </select>
              </label>
              <label className="mvp-field">
                <span>Reddit Thread URL *</span>
                <input
                  type="url"
                  required
                  value={evidenceForm.url}
                  onChange={(e) => setEvidenceForm((p) => ({ ...p, url: e.target.value }))}
                  placeholder="https://www.reddit.com/r/learnprogramming/comments/..."
                  data-testid="evidence-thread-url-input"
                />
              </label>
              <label className="mvp-field">
                <span>One-line Note</span>
                <input
                  value={evidenceForm.note}
                  onChange={(e) => setEvidenceForm((p) => ({ ...p, note: e.target.value }))}
                  placeholder="e.g. Recommended in 2026 DBMS prep thread"
                />
              </label>
            </div>
            <button type="submit" className="btn btn-primary btn-xs" style={{ marginTop: '10px' }} data-testid="evidence-thread-submit-btn">
              Attach Evidence Thread
            </button>
          </form>

          {/* Manual Instagram Candidate Form (Section 21.4) */}
          <form className="card" onSubmit={handleAddInstagramResource} data-testid="instagram-candidate-form">
            <h3 style={{ margin: '0 0 6px 0' }}>Add Resource from Instagram (Manual Candidate — Zero Scraping)</h3>
            <div className="mvp-form-grid">
              <label className="mvp-field">
                <span>Title *</span>
                <input
                  required
                  value={igForm.title}
                  onChange={(e) => setIgForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. SQL Cheat Sheet Reel"
                />
              </label>
              <label className="mvp-field">
                <span>Subject</span>
                <select
                  value={igForm.subject}
                  onChange={(e) => setIgForm((p) => ({ ...p, subject: e.target.value }))}
                >
                  {LEARNING_SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="mvp-field">
                <span>Instagram Post / Profile URL *</span>
                <input
                  type="url"
                  required
                  value={igForm.url}
                  onChange={(e) => setIgForm((p) => ({ ...p, url: e.target.value }))}
                  placeholder="https://www.instagram.com/p/..."
                />
              </label>
              <label className="mvp-field">
                <span>One-line Note</span>
                <input
                  value={igForm.note}
                  onChange={(e) => setIgForm((p) => ({ ...p, note: e.target.value }))}
                  placeholder="Key takeaway..."
                />
              </label>
            </div>
            <button type="submit" className="btn btn-ghost btn-xs" style={{ marginTop: '8px' }}>
              Save as Unvalidated Candidate
            </button>
          </form>
        </div>
      )}

    </div>
  );
}
