import { createLearningResource } from '../domain/canonicalModel.js';

export function buildYoutubePlaylistSearchUrl(query = '') {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(String(query || '').trim())}&sp=EgIQAw%253D%253D`;
}

export const PROVENANCE_LABELS = {
  user_named: 'User-named creator',
  user_recommended: 'User-recommended',
  community_validated: 'Community-validated (Reddit)',
  candidate: 'Suggested — not yet validated'
};

export const VERIFICATION_LABELS = {
  verified: 'Verified',
  seen_in_source: 'Seen in public source — verify',
  link_pending: 'Link pending',
  broken: 'Broken link'
};

export const SEED_LEARNING_RESOURCES = [
  // A. DSA & Problem Solving — Striver (takeUforward) & Love Babbar
  createLearningResource({
    id: 'res_takeuforward_channel',
    subject: 'DSA',
    kind: 'youtube_channel',
    title: 'takeUforward (Striver) YouTube Channel',
    creator: 'takeUforward (Striver)',
    url: 'https://www.youtube.com/c/takeUforward',
    channelUrl: 'https://www.youtube.com/c/takeUforward',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('takeUforward Strivers A2Z DSA Course'),
    language: 'English',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 1,
    provenance: 'user_named',
    verification: {
      status: 'seen_in_source',
      note: 'Public channel URL seen in docs/READMEs; verify live.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_striver_a2z_sheet',
    subject: 'DSA',
    kind: 'sheet',
    title: "Striver's A2Z DSA Sheet",
    creator: 'takeUforward (Striver)',
    url: 'https://takeuforward.org/dsa/strivers-a2z-sheet-learn-dsa-a-to-z',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('takeUforward Striver A2Z DSA Sheet'),
    language: 'English',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 2,
    provenance: 'user_recommended',
    verification: {
      status: 'seen_in_source',
      note: 'Canonical takeUforward A2Z sheet address seen in public sources; re-count problems at live page.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_striver_a2z_playlist',
    subject: 'DSA',
    kind: 'youtube_playlist',
    title: 'Strivers A2Z-DSA Course | DSA Playlist | Placements',
    creator: 'takeUforward (Striver)',
    url: '',
    channelUrl: 'https://www.youtube.com/c/takeUforward',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('takeUforward Strivers A2Z-DSA Course DSA Playlist Placements'),
    language: 'English',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 3,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Exact playlist ID must be resolved via YouTube Data API or pasted by user.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_striver_sde_sheet',
    subject: 'DSA',
    kind: 'sheet',
    title: "Striver's SDE Sheet",
    creator: 'takeUforward (Striver)',
    url: 'https://takeuforward.org/interviews/strivers-sde-sheet-top-coding-interview-problems/',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Striver SDE Sheet takeUforward'),
    language: 'English',
    level: 'Interview Prep',
    priority: 1,
    orderInSubject: 4,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Confirm live SDE Sheet URL.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_striver_recursion_playlist',
    subject: 'DSA',
    kind: 'youtube_playlist',
    title: 'Striver Recursion Series',
    creator: 'takeUforward (Striver)',
    playlistId: 'PLgUwDviBIf0rGlzIn_7rsaR2FQ5e6ZOL9',
    url: 'https://www.youtube.com/playlist?list=PLgUwDviBIf0rGlzIn_7rsaR2FQ5e6ZOL9',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Striver Recursion Series takeUforward'),
    language: 'English',
    level: 'Intermediate',
    priority: 2,
    orderInSubject: 5,
    provenance: 'user_named',
    verification: {
      status: 'seen_in_source',
      note: 'Playlist ID seen in public GitHub README; verify via check.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_striver_tree_playlist',
    subject: 'DSA',
    kind: 'youtube_playlist',
    title: 'Striver Tree Series',
    creator: 'takeUforward (Striver)',
    playlistId: 'PLgUwDviBIf0q8Hkd7bK2Bpryj2xVJk8Vk',
    url: 'https://www.youtube.com/playlist?list=PLgUwDviBIf0q8Hkd7bK2Bpryj2xVJk8Vk',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Striver Tree Series takeUforward'),
    language: 'English',
    level: 'Intermediate',
    priority: 2,
    orderInSubject: 6,
    provenance: 'user_named',
    verification: {
      status: 'seen_in_source',
      note: 'Playlist ID seen in public GitHub README; verify via check.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_striver_graph_playlist',
    subject: 'DSA',
    kind: 'youtube_playlist',
    title: 'Striver Graph Series',
    creator: 'takeUforward (Striver)',
    playlistId: 'PLgUwDviBIf0oE3gA41TKO2H5bHpPd7fzn',
    url: 'https://www.youtube.com/playlist?list=PLgUwDviBIf0oE3gA41TKO2H5bHpPd7fzn',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Striver Graph Series takeUforward'),
    language: 'English',
    level: 'Intermediate',
    priority: 2,
    orderInSubject: 7,
    provenance: 'user_named',
    verification: {
      status: 'seen_in_source',
      note: 'Playlist ID seen in public GitHub README; verify via check.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_striver_dp_playlist',
    subject: 'DSA',
    kind: 'youtube_playlist',
    title: 'Striver Dynamic Programming Series',
    creator: 'takeUforward (Striver)',
    playlistId: 'PLgUwDviBIf0qUlt5H_kiKYaNSqJ81PMMY',
    url: 'https://www.youtube.com/playlist?list=PLgUwDviBIf0qUlt5H_kiKYaNSqJ81PMMY',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Striver Dynamic Programming Series takeUforward'),
    language: 'English',
    level: 'Interview Prep',
    priority: 2,
    orderInSubject: 8,
    provenance: 'user_named',
    verification: {
      status: 'seen_in_source',
      note: 'Playlist ID seen in public GitHub README; verify via check.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_striver_trie_playlist',
    subject: 'DSA',
    kind: 'youtube_playlist',
    title: 'Striver Trie Series',
    creator: 'takeUforward (Striver)',
    playlistId: 'PLgUwDviBIf0pcIDCZnxhv0LkHf5KzG9zp',
    url: 'https://www.youtube.com/playlist?list=PLgUwDviBIf0pcIDCZnxhv0LkHf5KzG9zp',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Striver Trie Series takeUforward'),
    language: 'English',
    level: 'Interview Prep',
    priority: 2,
    orderInSubject: 9,
    provenance: 'user_named',
    verification: {
      status: 'seen_in_source',
      note: 'Playlist ID seen in public GitHub README; verify via check.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_love_babbar_dsa',
    subject: 'DSA',
    kind: 'youtube_playlist',
    title: 'Love Babbar DSA Playlist (Confirm preferred course)',
    creator: 'Love Babbar (CodeHelp)',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Love Babbar DSA Placement Course'),
    language: 'Hinglish',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 10,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'User confirmation needed on preferred Love Babbar DSA playlist; do not guess.'
    },
    addedBy: 'seed'
  }),

  // B. Web Development — CodeWithHarry (HTML/CSS/JS) & Hitesh Choudhary (React/Backend)
  createLearningResource({
    id: 'res_cwh_html',
    subject: 'Web Development',
    kind: 'youtube_playlist',
    title: 'CodeWithHarry — HTML Tutorial Playlist',
    creator: 'CodeWithHarry',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('CodeWithHarry HTML tutorial playlist'),
    language: 'Hinglish',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 1,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Resolve CodeWithHarry HTML playlist via YouTube Data API or user selection.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cwh_css',
    subject: 'Web Development',
    kind: 'youtube_playlist',
    title: 'CodeWithHarry — CSS Tutorial Playlist',
    creator: 'CodeWithHarry',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('CodeWithHarry CSS tutorial playlist'),
    language: 'Hinglish',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 2,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Resolve CodeWithHarry CSS playlist via YouTube Data API or user selection.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cwh_js',
    subject: 'Web Development',
    kind: 'youtube_playlist',
    title: 'CodeWithHarry — JavaScript Tutorial Playlist',
    creator: 'CodeWithHarry',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('CodeWithHarry JavaScript tutorial playlist'),
    language: 'Hinglish',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 3,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Resolve CodeWithHarry JavaScript playlist via YouTube Data API or user selection.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_hitesh_react',
    subject: 'Web Development',
    kind: 'youtube_playlist',
    title: 'Hitesh Choudhary — React Playlist',
    creator: 'Hitesh Choudhary (Chai aur Code)',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Hitesh Choudhary Chai aur React playlist'),
    language: 'Hinglish',
    level: 'Intermediate',
    priority: 1,
    orderInSubject: 4,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Resolve Hitesh Choudhary React playlist via YouTube Data API or user selection.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_hitesh_backend',
    subject: 'Backend & APIs',
    kind: 'youtube_playlist',
    title: 'Hitesh Choudhary — Backend & Full-Stack Series',
    creator: 'Hitesh Choudhary (Chai aur Code)',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Hitesh Choudhary Chai aur Backend playlist'),
    language: 'Hinglish',
    level: 'Intermediate',
    priority: 1,
    orderInSubject: 1,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Resolve Hitesh Choudhary backend playlist via YouTube Data API or user selection.'
    },
    addedBy: 'seed'
  }),

  // C. System Design — Gaurav Sen
  createLearningResource({
    id: 'res_gaurav_sen_sd',
    subject: 'System Design fundamentals',
    kind: 'youtube_playlist',
    title: 'Gaurav Sen — System Design Playlist',
    creator: 'Gaurav Sen',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Gaurav Sen System Design playlist'),
    language: 'English',
    level: 'Interview Prep',
    priority: 1,
    orderInSubject: 1,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Resolve Gaurav Sen system design playlist via YouTube Data API or user selection.'
    },
    addedBy: 'seed'
  }),

  // D. AI/ML Engineering & Applied ML — Padho with Pratyush (user's saved playlist)
  createLearningResource({
    id: 'res_padho_pratyush_playlist',
    subject: 'AI/ML Engineering',
    kind: 'youtube_playlist',
    title: 'Padho with Pratyush (Saved AI/ML Playlist — Paste URL)',
    creator: 'Padho with Pratyush',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Padho with Pratyush'),
    language: 'Hinglish',
    level: 'Intermediate',
    priority: 1,
    orderInSubject: 1,
    provenance: 'user_named',
    verification: {
      status: 'link_pending',
      note: 'Personal saved playlist URL required from user.'
    },
    addedBy: 'seed'
  }),

  // E. User-Recommended Library Resources (Section 17.4-E)
  createLearningResource({
    id: 'res_neetcode_python_beginners',
    subject: 'Python fundamentals',
    kind: 'course',
    title: 'Python for Beginners (NeetCode)',
    creator: 'NeetCode',
    url: 'https://neetcode.io/courses/python-for-beginners/0',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('NeetCode Python for Beginners'),
    language: 'English',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 1,
    provenance: 'user_recommended',
    verification: {
      status: 'link_pending',
      note: 'Confirm exact neetcode.io course path.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_neetcode_python_interviews',
    subject: 'DSA',
    kind: 'course',
    title: 'Python for Coding Interviews (NeetCode)',
    creator: 'NeetCode',
    url: 'https://neetcode.io/courses/python-for-coding-interviews/0',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('NeetCode Python for Coding Interviews'),
    language: 'English',
    level: 'Interview Prep',
    priority: 1,
    orderInSubject: 11,
    provenance: 'user_recommended',
    verification: {
      status: 'link_pending',
      note: 'Confirm exact neetcode.io course path.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_neso_c_programming',
    subject: 'C fundamentals',
    kind: 'youtube_playlist',
    title: 'C Programming (Neso Academy)',
    creator: 'Neso Academy',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Neso Academy C Programming'),
    language: 'English',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 1,
    provenance: 'user_recommended',
    verification: {
      status: 'link_pending',
      note: 'Resolve Neso Academy C Programming playlist via YouTube Data API or user check.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_neso_c_ds',
    subject: 'C fundamentals',
    kind: 'youtube_playlist',
    title: 'C Programming and Data Structures (Neso Academy)',
    creator: 'Neso Academy',
    url: '',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Neso Academy Data Structures C Programming'),
    language: 'English',
    level: 'Intermediate',
    priority: 2,
    orderInSubject: 2,
    provenance: 'user_recommended',
    verification: {
      status: 'link_pending',
      note: 'Resolve Neso Academy C & Data Structures playlist via YouTube Data API or user check.'
    },
    addedBy: 'seed'
  }),

  // F. Practice Hub (NeetCode, LeetCode, HackerRank — Section 20)
  createLearningResource({
    id: 'res_practice_neetcode_roadmap',
    subject: 'DSA',
    kind: 'practice_set',
    title: 'NeetCode Roadmap & Lists (Blind 75 / 150 / 250 / All)',
    creator: 'NeetCode',
    url: 'https://neetcode.io/roadmap',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('NeetCode roadmap'),
    language: 'English',
    level: 'Interview Prep',
    priority: 1,
    orderInSubject: 12,
    provenance: 'user_recommended',
    verification: {
      status: 'seen_in_source',
      note: 'neetcode.io public site seen in source; verify exact roadmap route.'
    },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_practice_leetcode_top150',
    subject: 'DSA',
    kind: 'practice_set',
    title: 'LeetCode Top Interview 150 Study Plan',
    creator: 'LeetCode',
    url: 'https://leetcode.com/studyplan/top-interview-150/',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('LeetCode Top Interview 150'),
    language: 'English',
    level: 'Interview Prep',
    priority: 1,
    orderInSubject: 13,
    provenance: 'user_named',
    verification: { status: 'link_pending', note: 'Confirm live study plan URL.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_practice_leetcode_75',
    subject: 'DSA',
    kind: 'practice_set',
    title: 'LeetCode 75 Study Plan',
    creator: 'LeetCode',
    url: 'https://leetcode.com/studyplan/leetcode-75/',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('LeetCode 75 study plan'),
    language: 'English',
    level: 'Intermediate',
    priority: 2,
    orderInSubject: 14,
    provenance: 'user_named',
    verification: { status: 'link_pending', note: 'Confirm live study plan URL.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_practice_leetcode_sql50',
    subject: 'SQL',
    kind: 'practice_set',
    title: 'LeetCode Top SQL 50 Study Plan',
    creator: 'LeetCode',
    url: 'https://leetcode.com/studyplan/top-sql-50/',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('LeetCode Top SQL 50'),
    language: 'English',
    level: 'Interview Prep',
    priority: 1,
    orderInSubject: 1,
    provenance: 'user_named',
    verification: { status: 'link_pending', note: 'Confirm live study plan URL.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_practice_hackerrank_kit',
    subject: 'DSA',
    kind: 'practice_set',
    title: 'HackerRank Interview Preparation Kit',
    creator: 'HackerRank',
    url: 'https://www.hackerrank.com/interview/interview-preparation-kit',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('HackerRank Interview Preparation Kit'),
    language: 'English',
    level: 'Beginner',
    priority: 2,
    orderInSubject: 15,
    provenance: 'user_named',
    verification: { status: 'link_pending', note: 'Confirm live HackerRank URL.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_practice_hackerrank_python',
    subject: 'Python fundamentals',
    kind: 'practice_set',
    title: 'HackerRank Python Domain',
    creator: 'HackerRank',
    url: 'https://www.hackerrank.com/domains/python',
    language: 'English',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 2,
    provenance: 'user_named',
    verification: { status: 'link_pending', note: 'Confirm live HackerRank Python domain URL.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_practice_hackerrank_c',
    subject: 'C fundamentals',
    kind: 'practice_set',
    title: 'HackerRank C Domain',
    creator: 'HackerRank',
    url: 'https://www.hackerrank.com/domains/c',
    language: 'English',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 3,
    provenance: 'user_named',
    verification: { status: 'link_pending', note: 'Confirm live HackerRank C domain URL.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_practice_hackerrank_sql',
    subject: 'SQL',
    kind: 'practice_set',
    title: 'HackerRank SQL Domain',
    creator: 'HackerRank',
    url: 'https://www.hackerrank.com/domains/sql',
    language: 'English',
    level: 'Beginner',
    priority: 1,
    orderInSubject: 2,
    provenance: 'user_named',
    verification: { status: 'link_pending', note: 'Confirm live HackerRank SQL domain URL.' },
    addedBy: 'seed'
  }),

  // G. Candidate Resources for Remaining Subjects (labelled Suggested — not yet validated until Reddit evidence + approval)
  createLearningResource({
    id: 'res_cand_sqlbolt',
    subject: 'SQL',
    kind: 'course',
    title: 'SQLBolt Interactive SQL Lessons',
    creator: 'SQLBolt',
    url: 'https://sqlbolt.com/',
    language: 'English',
    level: 'Beginner',
    priority: 2,
    orderInSubject: 3,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Candidate SQL resource; validate with Reddit evidence.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_datalemur',
    subject: 'SQL',
    kind: 'practice_set',
    title: 'DataLemur SQL Interview Questions',
    creator: 'DataLemur',
    url: 'https://datalemur.com/questions',
    language: 'English',
    level: 'Interview Prep',
    priority: 2,
    orderInSubject: 4,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Candidate SQL practice platform.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_dbms',
    subject: 'DBMS',
    kind: 'docs',
    title: 'DBMS Normalization, Indexing & ACID Notes (Candidate)',
    creator: 'Community Reference',
    url: 'https://www.postgresql.org/docs/current/indexes.html',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('DBMS full course Gate Smashers Neso Academy'),
    language: 'English',
    level: 'Intermediate',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'link_pending', note: 'Suggested — not yet validated with 2+ Reddit threads.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_oop',
    subject: 'OOP',
    kind: 'docs',
    title: 'Python OOP & SOLID Principles Guide (Candidate)',
    creator: 'Official Python Docs',
    url: 'https://docs.python.org/3/tutorial/classes.html',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('OOP SOLID principles Python'),
    language: 'English',
    level: 'Beginner',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Official Python docs; candidate curriculum item.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_os',
    subject: 'Operating Systems',
    kind: 'docs',
    title: 'Operating Systems Core Concepts (OSTEP Candidate)',
    creator: 'OSTEP',
    url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Operating Systems interview playlist Gate Smashers Neso'),
    language: 'English',
    level: 'Interview Prep',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Suggested — validate with Reddit evidence.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_cn',
    subject: 'Computer Networks',
    kind: 'docs',
    title: 'Computer Networks HTTP/TCP/DNS Reference (MDN Candidate)',
    creator: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Computer Networks playlist Gate Smashers'),
    language: 'English',
    level: 'Interview Prep',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Suggested — validate with Reddit evidence.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_data_eng',
    subject: 'Data Engineering',
    kind: 'docs',
    title: 'Data Engineering Zoomcamp / ETL Concepts (Candidate)',
    creator: 'DataTalksClub',
    url: 'https://github.com/DataTalksClub/data-engineering-zoomcamp',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Data Engineering Zoomcamp'),
    language: 'English',
    level: 'Intermediate',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Suggested — validate with Reddit evidence.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_analytics',
    subject: 'Data Analytics & BI',
    kind: 'practice_set',
    title: 'Data Analytics Metrics & Case Drills (Candidate)',
    creator: 'StrataScratch',
    url: 'https://platform.stratascratch.com/coding',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Data Analytics SQL KPI cohort tutorial'),
    language: 'English',
    level: 'Beginner',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Suggested — validate with Reddit evidence.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_cloud',
    subject: 'Cloud fundamentals',
    kind: 'docs',
    title: 'Cloud IAM, Object Storage & Serverless Basics (Candidate)',
    creator: 'AWS Skill Builder / Docs',
    url: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction.html',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('AWS Cloud Practitioner freeCodeCamp'),
    language: 'English',
    level: 'Beginner',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Suggested — validate with Reddit evidence.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_devops',
    subject: 'DevOps fundamentals',
    kind: 'docs',
    title: 'GitHub Actions & Docker Getting Started (Candidate)',
    creator: 'GitHub / Docker Docs',
    url: 'https://docs.github.com/en/actions/get-started/quickstart',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Docker GitHub Actions tutorial'),
    language: 'English',
    level: 'Intermediate',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Suggested — validate with Reddit evidence.' },
    addedBy: 'seed'
  }),
  createLearningResource({
    id: 'res_cand_tech_comm',
    subject: 'Technical Communication',
    kind: 'docs',
    title: 'STAR Behavioral & Project Walkthrough Guide (Candidate)',
    creator: 'Tech Interview Handbook',
    url: 'https://www.techinterviewhandbook.org/behavioral-interview/',
    fallbackSearchUrl: buildYoutubePlaylistSearchUrl('Software engineer behavioral interview STAR method'),
    language: 'English',
    level: 'Interview Prep',
    priority: 2,
    orderInSubject: 1,
    provenance: 'candidate',
    verification: { status: 'seen_in_source', note: 'Suggested — validate with Reddit evidence.' },
    addedBy: 'seed'
  })
];

export const SUBJECT_DEFAULT_RESOURCE_IDS = {
  'Python fundamentals': ['res_neetcode_python_beginners', 'res_practice_hackerrank_python'],
  'C fundamentals': ['res_neso_c_programming', 'res_neso_c_ds', 'res_practice_hackerrank_c'],
  DSA: [
    'res_striver_a2z_playlist',
    'res_love_babbar_dsa',
    'res_neetcode_python_interviews',
    'res_striver_a2z_sheet',
    'res_striver_sde_sheet',
    'res_practice_neetcode_roadmap',
    'res_practice_leetcode_top150'
  ],
  SQL: [
    'res_practice_leetcode_sql50',
    'res_practice_hackerrank_sql',
    'res_cand_sqlbolt',
    'res_cand_datalemur'
  ],
  DBMS: ['res_cand_dbms', 'res_practice_hackerrank_sql'],
  OOP: ['res_cand_oop'],
  'Operating Systems': ['res_cand_os'],
  'Computer Networks': ['res_cand_cn'],
  'Backend & APIs': ['res_hitesh_backend'],
  'System Design fundamentals': ['res_gaurav_sen_sd'],
  'Data Engineering': ['res_cand_data_eng'],
  'Data Analytics & BI': ['res_cand_analytics', 'res_practice_leetcode_sql50', 'res_practice_hackerrank_sql'],
  'Applied ML': ['res_padho_pratyush_playlist'],
  'Cloud fundamentals': ['res_cand_cloud'],
  'DevOps fundamentals': ['res_cand_devops'],
  'Technical Communication': ['res_cand_tech_comm'],
  'Web Development': ['res_cwh_html', 'res_cwh_css', 'res_cwh_js', 'res_hitesh_react', 'res_hitesh_backend'],
  'AI/ML Engineering': ['res_padho_pratyush_playlist']
};

export function mergeSeedLearningResourcesInDraft(draft) {
  if (!draft) return 0;
  if (!Array.isArray(draft.learningResources)) draft.learningResources = [];
  const existingIds = new Set(draft.learningResources.map((r) => r.id));
  let added = 0;
  for (const res of SEED_LEARNING_RESOURCES) {
    if (!existingIds.has(res.id)) {
      draft.learningResources.push(createLearningResource(res));
      added += 1;
    }
  }
  return added;
}
