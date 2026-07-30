export const dsaMasterPlanData = {
  title: "8-Week DSA Master Plan (Python)",
  subtitle: "Absolute Beginner Edition — Zero to Interview Ready",
  startingPoint: "Zero prior coding/DSA experience",
  dailyLoad: "~2.5-3 hrs weekdays, 4-5 hrs weekends",
  realityCheck: "True zero-to-interview-ready in 8 weeks is tight but doable if you're consistent — this plan front-loads language basics hard in Week 1, then moves fast. If you fall behind, protect the DSA weeks over polish; you can keep sharpening Python syntax as you go.",
  
  coreResources: [
    {
      category: "Language Basics",
      name: "CodeWithHarry Python Playlist",
      url: "https://www.youtube.com/playlist?list=PLu0W_9lII9agICnT8t4iYVSZ3eykIAOME",
      desc: "Videos 1-20 & OOP section for zero-to-one Python syntax",
      icon: "🐍",
      badge: "Week 1 Core"
    },
    {
      category: "DSA Structured Course",
      name: "Striver A2Z DSA Sheet & Playlist",
      url: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
      playlistUrl: "https://www.youtube.com/playlist?list=PLgUwDviBIf0oE3gA41TKO2H5bHpPd7fzn",
      desc: "Gold standard structured DSA curriculum & video walkthroughs",
      icon: "🚀",
      badge: "Weeks 2-7 Core"
    },
    {
      category: "Intuition & Backup",
      name: "Abdul Bari",
      url: "https://www.youtube.com/@abdul_bari",
      desc: "Whiteboard intuition, time complexity analysis, and algorithms",
      icon: "🎓",
      badge: "Complexity & Concepts"
    },
    {
      category: "Practice Platforms",
      name: "LeetCode Top 150 & HackerRank",
      url: "https://leetcode.com/studyplan/top-interview-150/",
      secondaryUrl: "https://www.hackerrank.com/domains/python",
      desc: "LeetCode Top 150, HackerRank Python, GfG & takeuforward sheet",
      icon: "💻",
      badge: "Daily Practice"
    }
  ],

  weeks: [
    {
      week: 1,
      title: "Week 1 — Python Fundamentals",
      subtitle: "No DSA yet — build the tool first",
      goal: "You can read and write basic Python without looking up syntax every line.",
      target: "Build core syntax & coding fluency",
      milestone: "Python Fluency Unlocked",
      days: [
        {
          id: "w1d1",
          day: 1,
          dayLabel: "Day 1",
          topic: "Variables, data types, input/output, operators",
          video: "CodeWithHarry Python playlist, videos 1-5",
          videoLink: "https://www.youtube.com/playlist?list=PLu0W_9lII9agICnT8t4iYVSZ3eykIAOME",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w1d2",
          day: 2,
          dayLabel: "Day 2",
          topic: "Conditionals (if/elif/else), loops (for/while)",
          video: "CodeWithHarry Python playlist, videos 6-9",
          videoLink: "https://www.youtube.com/playlist?list=PLu0W_9lII9agICnT8t4iYVSZ3eykIAOME",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w1d3",
          day: 3,
          dayLabel: "Day 3",
          topic: "Lists, tuples, sets, dictionaries",
          video: "CodeWithHarry Python playlist, videos 10-14",
          videoLink: "https://www.youtube.com/playlist?list=PLu0W_9lII9agICnT8t4iYVSZ3eykIAOME",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w1d4",
          day: 4,
          dayLabel: "Day 4",
          topic: "Functions, scope, recursion basics",
          video: "CodeWithHarry Python playlist, videos 15-17",
          videoLink: "https://www.youtube.com/playlist?list=PLu0W_9lII9agICnT8t4iYVSZ3eykIAOME",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w1d5",
          day: 5,
          dayLabel: "Day 5",
          topic: "Strings (slicing, methods), basic file handling",
          video: "CodeWithHarry Python playlist, videos 18-20",
          videoLink: "https://www.youtube.com/playlist?list=PLu0W_9lII9agICnT8t4iYVSZ3eykIAOME",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w1d6",
          day: 6,
          dayLabel: "Day 6 (Weekend)",
          topic: "OOP basics — classes, objects (just enough to read solutions)",
          video: "CodeWithHarry Python playlist, OOP section",
          videoLink: "https://www.youtube.com/playlist?list=PLu0W_9lII9agICnT8t4iYVSZ3eykIAOME",
          type: "weekend",
          hours: "4 hrs"
        },
        {
          id: "w1d7",
          day: 7,
          dayLabel: "Day 7 (Weekend)",
          topic: "Solve 15-20 super basic problems (loops, conditionals, string manipulation)",
          video: "HackerRank Python Domain",
          videoLink: "https://www.hackerrank.com/domains/python",
          type: "practice",
          hours: "4 hrs"
        }
      ]
    },
    {
      week: 2,
      title: "Week 2 — Time/Space Complexity + Arrays + Hashing",
      subtitle: "The language of DSA & foundational data structures",
      target: "~25 problems target",
      milestone: "Arrays & Hashing Mastered",
      days: [
        {
          id: "w2d1",
          day: 1,
          dayLabel: "Day 1",
          topic: "Big-O notation, time/space complexity — do this before anything else, it's the language of DSA",
          video: "Abdul Bari — 'Time Complexity'",
          videoLink: "https://www.youtube.com/watch?v=9TlHvipP5yA",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w2d2",
          day: 2,
          dayLabel: "Day 2",
          topic: "Arrays basics, traversal, prefix sums",
          video: "Striver A2Z, Arrays section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w2d3",
          day: 3,
          dayLabel: "Day 3",
          topic: "Two pointers + sliding window intro",
          video: "Striver A2Z, Arrays section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w2d4",
          day: 4,
          dayLabel: "Day 4",
          topic: "Sorting algorithms (bubble/selection/insertion — concept only, then move on)",
          video: "Abdul Bari sorting playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLDN4rrl48XKpZkf03iYFl-O29szjTrs_O",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w2d5",
          day: 5,
          dayLabel: "Day 5",
          topic: "Hashing — dictionaries/sets for frequency problems",
          video: "Striver A2Z, Hashing section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w2d6",
          day: 6,
          dayLabel: "Day 6 (Weekend)",
          topic: "Practice: 10 array + hashing problems (LeetCode Easy)",
          video: "LeetCode Top Interview 150",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        },
        {
          id: "w2d7",
          day: 7,
          dayLabel: "Day 7 (Weekend)",
          topic: "Practice: 8 more + review mistakes",
          video: "LeetCode / takeuforward sheet",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        }
      ]
    },
    {
      week: 3,
      title: "Week 3 — Binary Search + Strings + Recursion",
      subtitle: "Logarithmic efficiency and call stack mastery",
      target: "~25 problems target",
      milestone: "Binary Search & Recursion Unlocked",
      days: [
        {
          id: "w3d1",
          day: 1,
          dayLabel: "Day 1",
          topic: "Binary search on arrays",
          video: "Striver A2Z, Binary Search section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w3d2",
          day: 2,
          dayLabel: "Day 2",
          topic: "Binary search on answer (search space problems)",
          video: "Striver A2Z, Binary Search section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w3d3",
          day: 3,
          dayLabel: "Day 3",
          topic: "String basics — pattern matching intuition",
          video: "Striver A2Z, Strings section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w3d4",
          day: 4,
          dayLabel: "Day 4",
          topic: "Recursion — how the call stack works (spend real time here, it's foundational for trees/DP later)",
          video: "Striver Recursion playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0k-vwZBjq6DPRJ5cCr7g4rH",
          type: "concept",
          hours: "3 hrs"
        },
        {
          id: "w3d5",
          day: 5,
          dayLabel: "Day 5",
          topic: "Recursion practice — subsets, permutations",
          video: "Striver Recursion playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0k-vwZBjq6DPRJ5cCr7g4rH",
          type: "practice",
          hours: "2.5 hrs"
        },
        {
          id: "w3d6",
          day: 6,
          dayLabel: "Day 6 (Weekend)",
          topic: "Practice: 10 mixed problems",
          video: "LeetCode Top 150",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        },
        {
          id: "w3d7",
          day: 7,
          dayLabel: "Day 7 (Weekend)",
          topic: "Practice: 8 more + review",
          video: "LeetCode / GfG",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        }
      ]
    },
    {
      week: 4,
      title: "Week 4 — Linked List + Stack/Queue",
      subtitle: "Linear Data Structures & Checkpoint",
      target: "~25 problems target",
      milestone: "All Linear Data Structures Complete",
      days: [
        {
          id: "w4d1",
          day: 1,
          dayLabel: "Day 1",
          topic: "Linked list basics — traversal, insertion, deletion",
          video: "Striver A2Z, Linked List section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w4d2",
          day: 2,
          dayLabel: "Day 2",
          topic: "Linked list — reverse, cycle detection (Floyd's)",
          video: "Striver A2Z, Linked List section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w4d3",
          day: 3,
          dayLabel: "Day 3",
          topic: "Stack basics — implementation, valid parentheses",
          video: "Striver A2Z, Stack & Queue section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w4d4",
          day: 4,
          dayLabel: "Day 4",
          topic: "Queue basics, circular queue",
          video: "Striver A2Z, Stack & Queue section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w4d5",
          day: 5,
          dayLabel: "Day 5",
          topic: "Monotonic stack (next greater element pattern)",
          video: "Striver A2Z, Stack & Queue section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w4d6",
          day: 6,
          dayLabel: "Day 6 (Weekend)",
          topic: "Practice: 10 problems",
          video: "LeetCode Stack / Queue",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        },
        {
          id: "w4d7",
          day: 7,
          dayLabel: "Day 7 (Weekend)",
          topic: "Checkpoint mock test — 5 timed problems, no hints, 90 min",
          video: "Timed Mock Test (LeetCode Assessment)",
          videoLink: "https://leetcode.com/assessment/",
          type: "mock",
          hours: "4 hrs"
        }
      ]
    },
    {
      week: 5,
      title: "Week 5 — Trees + BST",
      subtitle: "Hierarchical data structures, traversals & binary search trees",
      target: "~25 problems target",
      milestone: "Trees & BST Mastery",
      days: [
        {
          id: "w5d1",
          day: 1,
          dayLabel: "Day 1",
          topic: "Binary tree traversals (inorder/preorder/postorder/level order)",
          video: "Striver A2Z, Trees section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w5d2",
          day: 2,
          dayLabel: "Day 2",
          topic: "Tree properties — height, diameter, balanced check",
          video: "Striver A2Z, Trees section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w5d3",
          day: 3,
          dayLabel: "Day 3",
          topic: "Tree views — top/bottom/left/right view",
          video: "Striver A2Z, Trees section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w5d4",
          day: 4,
          dayLabel: "Day 4",
          topic: "BST — search, insert, delete, validate",
          video: "Striver A2Z, BST section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w5d5",
          day: 5,
          dayLabel: "Day 5",
          topic: "BST advanced — kth smallest, LCA in BST",
          video: "Striver A2Z, BST section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w5d6",
          day: 6,
          dayLabel: "Day 6 (Weekend)",
          topic: "Practice: 10 tree/BST problems",
          video: "LeetCode Trees",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        },
        {
          id: "w5d7",
          day: 7,
          dayLabel: "Day 7 (Weekend)",
          topic: "Practice: 8 more + review",
          video: "LeetCode / GfG",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        }
      ]
    },
    {
      week: 6,
      title: "Week 6 — Graphs",
      subtitle: "BFS, DFS, topological sort & shortest path algorithms",
      target: "~25 problems target",
      milestone: "Graph Algorithms Complete",
      days: [
        {
          id: "w6d1",
          day: 1,
          dayLabel: "Day 1",
          topic: "Graph representation, BFS, DFS",
          video: "Striver Graphs playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0oE3gA41TKO2H5bHpPd7fzn",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w6d2",
          day: 2,
          dayLabel: "Day 2",
          topic: "Cycle detection (directed + undirected), topological sort",
          video: "Striver Graphs playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0oE3gA41TKO2H5bHpPd7fzn",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w6d3",
          day: 3,
          dayLabel: "Day 3",
          topic: "Shortest path — BFS-based, Dijkstra's",
          video: "Striver Graphs playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0oE3gA41TKO2H5bHpPd7fzn",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w6d4",
          day: 4,
          dayLabel: "Day 4",
          topic: "Union-Find, MST basics (Prim's/Kruskal's) — conceptual pass only",
          video: "Striver Graphs playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0oE3gA41TKO2H5bHpPd7fzn",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w6d5",
          day: 5,
          dayLabel: "Day 5",
          topic: "Common patterns — number of islands, bipartite check",
          video: "Striver Graphs playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0oE3gA41TKO2H5bHpPd7fzn",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w6d6",
          day: 6,
          dayLabel: "Day 6 (Weekend)",
          topic: "Practice: 10 graph problems",
          video: "LeetCode Graphs",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        },
        {
          id: "w6d7",
          day: 7,
          dayLabel: "Day 7 (Weekend)",
          topic: "Practice: 8 more + review",
          video: "LeetCode / GfG",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        }
      ]
    },
    {
      week: 7,
      title: "Week 7 — Dynamic Programming",
      subtitle: "The hardest topic — give it the full week",
      target: "~25 problems target",
      milestone: "Dynamic Programming Mastered",
      days: [
        {
          id: "w7d1",
          day: 1,
          dayLabel: "Day 1",
          topic: "What DP actually is — memoization vs tabulation",
          video: "Striver DP playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0k9DoXcfp_KJvzPnKWaY_YT",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w7d2",
          day: 2,
          dayLabel: "Day 2",
          topic: "1D DP — climbing stairs, house robber",
          video: "Striver DP playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0k9DoXcfp_KJvzPnKWaY_YT",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w7d3",
          day: 3,
          dayLabel: "Day 3",
          topic: "2D DP — unique paths, min path sum (grids)",
          video: "Striver DP playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0k9DoXcfp_KJvzPnKWaY_YT",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w7d4",
          day: 4,
          dayLabel: "Day 4",
          topic: "DP on subsequences — LIS, LCS",
          video: "Striver DP playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0k9DoXcfp_KJvzPnKWaY_YT",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w7d5",
          day: 5,
          dayLabel: "Day 5",
          topic: "0/1 Knapsack pattern",
          video: "Striver DP playlist",
          videoLink: "https://www.youtube.com/playlist?list=PLgUwDviBIf0k9DoXcfp_KJvzPnKWaY_YT",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w7d6",
          day: 6,
          dayLabel: "Day 6 (Weekend)",
          topic: "Practice: 10 DP problems (easy → medium)",
          video: "LeetCode DP",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        },
        {
          id: "w7d7",
          day: 7,
          dayLabel: "Day 7 (Weekend)",
          topic: "Practice: 8 more + review",
          video: "LeetCode / GfG",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "4.5 hrs"
        }
      ]
    },
    {
      week: 8,
      title: "Week 8 — Consolidation + Mocks + Weak-Area Fix",
      subtitle: "Interview polish, weak-area drilling & company readiness",
      target: "Zero-to-Interview Ready Milestone",
      milestone: "Interview Ready!",
      days: [
        {
          id: "w8d1",
          day: 1,
          dayLabel: "Day 1",
          topic: "Redo your 10 hardest problems from weeks 1-7, cold, no solutions",
          video: "Self Review / Cold Coding",
          videoLink: "https://leetcode.com/problemset/all/",
          type: "practice",
          hours: "2.5 hrs"
        },
        {
          id: "w8d2",
          day: 2,
          dayLabel: "Day 2",
          topic: "Bit manipulation basics (quick topic, often 1-2 interview qs)",
          video: "Striver playlist, Bit Manipulation section",
          videoLink: "https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2",
          type: "concept",
          hours: "2.5 hrs"
        },
        {
          id: "w8d3",
          day: 3,
          dayLabel: "Day 3",
          topic: "Weak-area drilling — check your tracker, pick worst 2 topics, 8 problems",
          video: "Targeted Weak-Area Drilling",
          videoLink: "https://leetcode.com/studyplan/top-interview-150/",
          type: "practice",
          hours: "2.5 hrs"
        },
        {
          id: "w8d4",
          day: 4,
          dayLabel: "Day 4",
          topic: "Timed contest — LeetCode weekly or Codeforces Div 4",
          video: "LeetCode Weekly Contest / Codeforces",
          videoLink: "https://leetcode.com/contest/",
          type: "mock",
          hours: "2.5 hrs"
        },
        {
          id: "w8d5",
          day: 5,
          dayLabel: "Day 5",
          topic: "Mock interview (with a friend, or simulate: 45 min, 2 problems, talk out loud)",
          video: "Mock Interview Simulation (Pramp / Friend)",
          videoLink: "https://pramp.com",
          type: "mock",
          hours: "2.5 hrs"
        },
        {
          id: "w8d6",
          day: 6,
          dayLabel: "Day 6 (Weekend)",
          topic: "Company-specific practice — GfG 'Interview Experience' + LeetCode company-tagged problems",
          video: "GfG Interview Experiences / LeetCode",
          videoLink: "https://www.geeksforgeeks.org/company-interview-corner/",
          type: "practice",
          hours: "4.5 hrs"
        },
        {
          id: "w8d7",
          day: 7,
          dayLabel: "Day 7 (Weekend)",
          topic: "Light review only. No new topics. Rest.",
          video: "Rest & Final Mindset Preparation",
          videoLink: "#",
          type: "rest",
          hours: "2 hrs"
        }
      ]
    }
  ]
};
