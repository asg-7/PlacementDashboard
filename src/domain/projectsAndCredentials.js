import {
  createCredential,
  createProject,
  createProjectMilestone,
  createStableId
} from './canonicalModel.js';

export const PROJECT_DECISIONS = ['unreviewed', 'finish', 'polish', 'merge', 'archive', 'hold', 'done'];

export const ASG7_GITHUB_REPOS_SNAPSHOT = [
  { name: 'PlacementDashboard', githubFullName: 'asg-7/PlacementDashboard', primaryLanguage: 'JavaScript', createdAt: '2026-06-02', lastPushAt: '2026-12-04', sizeKb: 1024, commitCount: 23, liveUrl: 'https://placement-dashboard-lyart.vercel.app', tier: 1, decision: 'finish', decisionReason: 'Tier 1 suggested: active, deployed, 23 commits, demonstrates full-stack React/testing.', priorityGroup: 'first', targetRoleAlignment: ['Software Engineering', 'Full-Stack'], learningSubjects: ['Web Development', 'Backend & APIs'], hasAuditedFiles: true },
  { name: 'grocery-intelligence', githubFullName: 'asg-7/grocery-intelligence', primaryLanguage: 'TypeScript', createdAt: '2026-05-12', lastPushAt: '2026-05-16', sizeKb: 256, liveUrl: 'https://grocery-intelligence-zeta.vercel.app', tier: 1, decision: 'finish', decisionReason: 'Tier 1 suggested: deployed TypeScript/Next.js app + extension folder; strong modern web stack signal.', priorityGroup: 'first', targetRoleAlignment: ['Software Engineering', 'Data Analytics'], learningSubjects: ['Web Development', 'Backend & APIs'], hasConfidentialDataWarning: true },
  { name: 'resumeiq', githubFullName: 'asg-7/resumeiq', primaryLanguage: 'Python', createdAt: '2026-05-26', lastPushAt: '2026-06-02', sizeKb: 2048, liveUrl: 'https://resumeiq-puce.vercel.app', tier: 1, decision: 'finish', decisionReason: 'Tier 1 suggested: deployed, directly relevant to placements; finish & document limitations.', priorityGroup: 'first', targetRoleAlignment: ['Backend Development', 'Applied Machine Learning'], learningSubjects: ['Python fundamentals', 'Backend & APIs'] },
  { name: 'Machine-Failure-Prediction-Uptime-Analytics-System', githubFullName: 'asg-7/Machine-Failure-Prediction-Uptime-Analytics-System', primaryLanguage: 'Python', createdAt: '2026-04-22', lastPushAt: '2026-05-06', sizeKb: 488, tier: 1, decision: 'finish', decisionReason: 'Tier 1 suggested: clear RUL estimation & failure classification ML story; needs README, metrics & demo.', priorityGroup: 'first', targetRoleAlignment: ['Data Analytics', 'Applied Machine Learning'], learningSubjects: ['Applied ML', 'AI/ML Engineering'] },
  { name: 'ev-battery-major-project', githubFullName: 'asg-7/ev-battery-major-project', primaryLanguage: 'Python', createdAt: '2026-09-03', lastPushAt: '2026-09-03', sizeKb: 263168, tier: 2, decision: 'polish', decisionReason: 'Tier 2 suggested: major project, but ~257 MB indicates committed data/binaries; clean repo & consider merging EV_Battery_Health.', priorityGroup: 'second', targetRoleAlignment: ['Applied Machine Learning'], learningSubjects: ['Applied ML'] },
  { name: 'Machine-Delay-Breakdown-System-TSDPL', githubFullName: 'asg-7/Machine-Delay-Breakdown-System-TSDPL', primaryLanguage: 'JavaScript', createdAt: '2026-05-20', lastPushAt: '2026-06-10', sizeKb: 2048, liveUrl: 'https://machine-delay-breakdown-system-tsdp.vercel.app', tier: 2, decision: 'polish', decisionReason: 'Tier 2 suggested: industrial analytics; requires TSDPL confidentiality & permission check before showcasing.', priorityGroup: 'second', hasConfidentialDataWarning: true, targetRoleAlignment: ['Data Engineering', 'Backend Development'], learningSubjects: ['Data Engineering'] },
  { name: 'Onepager_Dashboard_TSDPL', githubFullName: 'asg-7/Onepager_Dashboard_TSDPL', primaryLanguage: 'HTML', createdAt: '2026-05-06', lastPushAt: '2026-05-18', sizeKb: 787, tier: 2, decision: 'polish', decisionReason: 'Tier 2 suggested: TSDPL reporting dashboard; requires confidentiality & permission check.', priorityGroup: 'second', hasConfidentialDataWarning: true, targetRoleAlignment: ['Data Analytics'], learningSubjects: ['Data Analytics & BI'] },
  { name: 'PujoAtlas', githubFullName: 'asg-7/PujoAtlas', primaryLanguage: 'JavaScript', createdAt: '2026-10-01', lastPushAt: '2026-10-09', sizeKb: 1229, liveUrl: 'https://asg-7.github.io/PujoAtlas', tier: 2, decision: 'polish', decisionReason: 'Tier 2 suggested: deployed & recent; needs description & README.', priorityGroup: 'second', hasConfidentialDataWarning: true, targetRoleAlignment: ['Software Engineering'], learningSubjects: ['Web Development'] },
  { name: 'SLIT_CTL-Management-Dashboard-', githubFullName: 'asg-7/SLIT_CTL-Management-Dashboard-', primaryLanguage: 'HTML', createdAt: '2026-06-24', lastPushAt: '2026-06-24', sizeKb: 39936, tier: 2, decision: 'polish', decisionReason: 'Tier 2 suggested: ~39 MB suggests committed data; clean & sanitize before showcasing.', priorityGroup: 'second', hasConfidentialDataWarning: true, targetRoleAlignment: ['Data Analytics'], learningSubjects: ['Data Analytics & BI'] },
  { name: 'EV_Battery_Health', githubFullName: 'asg-7/EV_Battery_Health', primaryLanguage: 'Python', createdAt: '2026-06-02', lastPushAt: '2026-06-02', sizeKb: 46, tier: 3, decision: 'merge', decisionReason: 'Tier 3 suggested: probable precursor to ev-battery-major-project.', priorityGroup: 'lower', learningSubjects: ['Applied ML'] },
  { name: 'TradingBot', githubFullName: 'asg-7/TradingBot', primaryLanguage: 'Python', createdAt: '2026-07-03', lastPushAt: '2026-07-03', sizeKb: 59, tier: 3, decision: 'hold', decisionReason: 'Tier 3 suggested: Hold & verify zero API keys/broker credentials in git history.', priorityGroup: 'lower', hasConfidentialDataWarning: true, learningSubjects: ['Python fundamentals'] },
  { name: 'neetcode-submissions', githubFullName: 'asg-7/neetcode-submissions', primaryLanguage: '', createdAt: '2026-06-02', lastPushAt: '2026-06-02', sizeKb: 1, tier: 3, decision: 'hold', decisionReason: 'Infrastructure repo for NeetCode GitHub Sync (DSA import).', priorityGroup: 'lower', learningSubjects: ['DSA'] },
  { name: 'asg-7', githubFullName: 'asg-7/asg-7', primaryLanguage: '', createdAt: '2025-05-14', lastPushAt: '2026-05-13', sizeKb: 23, tier: 3, decision: 'polish', decisionReason: 'GitHub profile README repo; point to Tier 1 projects.', priorityGroup: 'lower' },
  { name: 'kissan-ai', githubFullName: 'asg-7/kissan-ai', primaryLanguage: 'HTML', createdAt: '2026-03-26', lastPushAt: '2026-03-26', sizeKb: 47, tier: 3, decision: 'archive', decisionReason: 'Tier 3 suggested: early experiment; keep for history unless extended.', priorityGroup: 'lower' },
  { name: 'swe_project', githubFullName: 'asg-7/swe_project', primaryLanguage: 'HTML', createdAt: '2026-04-04', lastPushAt: '2026-04-04', sizeKb: 2048, tier: 3, decision: 'archive', decisionReason: 'Tier 3 suggested: coursework repo.', priorityGroup: 'lower' },
  { name: 'AD-LAB-EXPERIMENTS-', githubFullName: 'asg-7/AD-LAB-EXPERIMENTS-', primaryLanguage: '', createdAt: '2025-12-04', lastPushAt: '2025-12-04', sizeKb: 4812, tier: 3, decision: 'archive', decisionReason: 'Tier 3 suggested: lab experiments repo.', priorityGroup: 'lower' },
  { name: 'salaryprediction', githubFullName: 'asg-7/salaryprediction', primaryLanguage: 'Jupyter Notebook', createdAt: '2025-09-10', lastPushAt: '2025-09-10', sizeKb: 11, tier: 3, decision: 'archive', decisionReason: 'Tier 3 suggested: early notebook experiment.', priorityGroup: 'lower' },
  { name: 'taskmanagerappv1', githubFullName: 'asg-7/taskmanagerappv1', primaryLanguage: '', createdAt: '2026-03-12', lastPushAt: '2026-03-12', sizeKb: 0, tier: 3, decision: 'archive', decisionReason: 'Tier 3 suggested: 0 KB empty repo.', priorityGroup: 'lower' },
  { name: 'calculator-in-html', githubFullName: 'asg-7/calculator-in-html', primaryLanguage: 'HTML', createdAt: '2025-05-22', lastPushAt: '2025-05-22', sizeKb: 2, tier: 3, decision: 'archive', decisionReason: 'Tier 3 suggested: early HTML exercise.', priorityGroup: 'lower' }
];

export const PROJECT_STATUSES = [
  'Audit',
  'Scope',
  'Development',
  'Testing',
  'Beta',
  'Deployed',
  'Portfolio ready'
];

export const PROJECT_PRIORITY_GROUPS = [
  { id: 'first', label: 'First Priority' },
  { id: 'second', label: 'Second Priority' },
  { id: 'lower', label: 'Lower Priority' }
];

export const PORTFOLIO_CHECKLIST_ITEMS = [
  { key: 'problemStatement', label: 'Clear problem statement & target user' },
  { key: 'accurateFeatures', label: 'Accurate feature list matching actual code' },
  { key: 'cleanRepo', label: 'Clean repository structure & hygiene' },
  { key: 'reproducibleSetup', label: 'Reproducible setup (README & dependencies)' },
  { key: 'architectureDiagram', label: 'Architecture diagram' },
  { key: 'dataSchema', label: 'Data schema documented' },
  { key: 'workingDemo', label: 'Working live demo or verified local run' },
  { key: 'tests', label: 'Automated tests present & passing' },
  { key: 'screenshotsVideo', label: 'Screenshots or walkthrough video' },
  { key: 'honestLimitations', label: 'Honest limitations & edge cases documented' },
  { key: 'securityPrivacyReview', label: 'Security & privacy review (no secrets or confidential TSDPL data)' },
  { key: 'resumeBulletAlignment', label: 'Resume bullet wording strictly matches implementation' }
];

export const SEED_PROJECTS_SPEC = [
  {
    name: 'Machine Failure Prediction & Uptime Analytics System',
    priorityGroup: 'first',
    targetRoleAlignment: ['Data Analytics', 'Applied Machine Learning'],
    techStack: ['Python', 'Scikit-learn'],
    visibility: 'unknown',
    description: 'Predictive failure analytics system from PRD inventory (not present in current local workspace; requires repo audit).',
    notes: 'Reconcile Random Forest/model claims with code; document sparse failure history and time-to-failure limits.'
  },
  {
    name: 'Machine Delay Breakdown System (TSDPL)',
    priorityGroup: 'first',
    targetRoleAlignment: ['Backend Development', 'Data Engineering'],
    techStack: [],
    visibility: 'unknown',
    hasConfidentialDataWarning: true,
    description: 'Industrial delay breakdown system (not present locally; requires strict confidential data sanitization before showcasing).',
    notes: 'TSDPL privacy gate: review auth, RLS/DB policies, secrets; replace any factory/operator/SAP data with synthetic samples.'
  },
  {
    name: 'ResumeIQ',
    priorityGroup: 'first',
    repoUrl: 'https://github.com/asg-7/resumeiq',
    targetRoleAlignment: ['Backend Development', 'Applied Machine Learning'],
    techStack: ['Python', 'JavaScript/Frontend', 'Vercel'],
    visibility: 'unknown',
    description: 'Local workspace inspected: contains backend/, frontend/, screenshots/, vercel.json, README.md. Deployment/test state needs live audit.',
    notes: 'PRD §8.4: label ATS scores & salary estimates approximate and document parser failures.'
  },
  {
    name: 'Grocery Intelligence',
    priorityGroup: 'first',
    repoUrl: 'https://github.com/asg-7/grocery-intelligence',
    targetRoleAlignment: ['Software Engineering', 'Data Analytics'],
    techStack: ['Next.js', 'TypeScript', 'Browser Extension'],
    visibility: 'unknown',
    hasConfidentialDataWarning: true,
    description: 'Local workspace inspected: Next.js app + extension/, .env.example, eslint.config.mjs, README.md (.env.local present locally — keep excluded).',
    notes: 'PRD §8.4: test extension selectors/DOM assumptions and confirm .env.local secrets stay excluded.'
  },
  {
    name: 'EV Battery Major Project',
    priorityGroup: 'first',
    targetRoleAlignment: ['Applied Machine Learning', 'Data Analytics'],
    techStack: ['Python'],
    visibility: 'unknown',
    description: 'Major EV battery project referenced in PRD §8.1 (distinct local EV_Battery_Health folder found; major repo itself unverified).',
    notes: 'Document validation splits and cross-battery generalisation limits before portfolio release.'
  },
  {
    name: 'PujoAtlas',
    priorityGroup: 'second',
    repoUrl: 'https://github.com/asg-7/PujoAtlas',
    targetRoleAlignment: ['Software Engineering', 'Data Engineering'],
    techStack: ['Astro', 'Node/Server', 'Netlify'],
    visibility: 'unknown',
    hasConfidentialDataWarning: true,
    description: 'Local workspace inspected: Astro app + server/, data/, scripts/, netlify.toml (.env present locally — verify gitignore & no leaked keys).',
    notes: 'PRD §8.4: validate map data, links, counts, and mobile responsiveness.'
  },
  {
    name: 'SLIT/CTL Management Dashboard',
    priorityGroup: 'second',
    targetRoleAlignment: ['Data Analytics', 'Software Engineering'],
    techStack: [],
    visibility: 'unknown',
    hasConfidentialDataWarning: true,
    description: 'Industrial dashboard from PRD §8.1 (not present locally; requires TSDPL confidentiality review).',
    notes: 'Reconcile README and Excel ingestion claims with actual code; use synthetic sample data only.'
  },
  {
    name: 'Onepager Dashboard (TSDPL)',
    priorityGroup: 'second',
    targetRoleAlignment: ['Data Analytics'],
    techStack: [],
    visibility: 'unknown',
    hasConfidentialDataWarning: true,
    description: 'TSDPL onepager reporting dashboard from PRD §8.1 (not present locally; confidential data warning active).',
    notes: 'Inspect screenshots/spreadsheets for confidential plant/maintenance info before external sharing.'
  },
  {
    name: 'KissanAI',
    priorityGroup: 'second',
    targetRoleAlignment: ['Applied Machine Learning', 'Software Engineering'],
    techStack: [],
    visibility: 'unknown',
    description: 'Agricultural AI project from PRD §8.1 (not present in local workspace; audit required).',
    notes: 'Ensure source-backed agricultural advice and explicit model/data limitations.'
  },
  {
    name: 'TradingBot',
    priorityGroup: 'lower',
    repoUrl: 'https://github.com/asg-7/TradingBot',
    targetRoleAlignment: ['Python', 'Backend Development'],
    techStack: ['Python', 'CLI', 'pytest'],
    visibility: 'unknown',
    description: 'Local workspace inspected: bot/, tests/, cli.py, requirements.txt, README.md.',
    notes: 'PRD §8.4: explicitly distinguish simulated/testnet runs from live trading; verify logs contain zero API keys.'
  },
  {
    name: 'Smart Traffic',
    priorityGroup: 'lower',
    targetRoleAlignment: ['Applied Machine Learning'],
    techStack: [],
    visibility: 'unknown',
    description: 'Traffic analysis concept from PRD §8.2 (not found locally; unverified).',
    notes: 'Lower priority unless target role directly emphasises computer vision / traffic modelling.'
  },
  {
    name: 'Salary Predictor',
    priorityGroup: 'lower',
    targetRoleAlignment: ['Applied Machine Learning', 'Data Analytics'],
    techStack: [],
    visibility: 'unknown',
    description: 'ML salary prediction project referenced in PRD §8.1/§8.2 (unverified remote/completion status).',
    notes: 'Lower priority unless relevant to target analytics/ML roles.'
  }
];

export const DEFAULT_POST_MVP_IDEAS = [
  {
    id: 'postmvp-messy-data-lakehouse',
    name: 'Messy Public-Data Medallion Lakehouse (Bronze -> Silver -> Gold + Quality Checks)',
    kind: 'role_aligned_idea',
    targetUsers: 'Data engineering hiring teams & analysts handling dirty CSV/JSON/CDC feeds',
    problemStatement: 'Real-world public health / census feeds ship with schema drift, corrupted encodings, and nested JSON — build a local Bronze->Silver->Gold pipeline (Postgres/DuckDB/dbt/CDC) with deterministic validation & failure benchmarks.',
    status: 'post_mvp_backlog',
    isBlockedPlaceholder: false,
    interviewCount: 0,
    pilotTesterCount: 0,
    competitorsDocumented: false,
    hasProblemBrief: false,
    validationEvidence: 'Sourced from r/dataengineering discussions on real production pipeline resilience vs generic tutorial scripts.',
    gatingCriteria: 'Keep outside 7-day MVP placement execution until existing GitHub projects reach Portfolio ready.'
  },
  {
    id: 'postmvp-git-ast-regression-mapper',
    name: 'Git Diff + Pytest AST Bug-Trace Visualizer',
    kind: 'role_aligned_idea',
    targetUsers: 'Python/backend developers debugging test regressions across commits',
    problemStatement: 'Maps recent git diffs via Python AST parsing directly to failing pytest stack traces to isolate broken functions without LLM hallucination bloat.',
    status: 'post_mvp_backlog',
    isBlockedPlaceholder: false,
    interviewCount: 0,
    pilotTesterCount: 0,
    competitorsDocumented: false,
    hasProblemBrief: false,
    validationEvidence: 'Sourced from r/programming & r/SideProject developer micro-utility discussions (real daily developer friction, not a generic OpenCV/chatbot clone).',
    gatingCriteria: 'Validate scope after existing priority projects (ResumeIQ, Grocery Intelligence, EV_Battery_Health, PujoAtlas) are Portfolio ready.'
  },
  {
    id: 'postmvp-labledger',
    name: 'LabLedger — Lab Inventory & Traceability (Placeholder)',
    kind: 'blocked_placeholder',
    targetUsers: 'University research labs, teaching labs, small biotech teams & lab technicians',
    problemStatement: 'Unvalidated hypothesis: labs may track reagents, lot/expiry dates, and stock movement across disconnected spreadsheets.',
    status: 'blocked_mvp',
    isBlockedPlaceholder: true,
    interviewCount: 0,
    pilotTesterCount: 0,
    competitorsDocumented: false,
    hasProblemBrief: false,
    validationEvidence: 'Blocked unvalidated placeholder (PRD §8.5). Zero user interviews conducted.',
    gatingCriteria: 'Requires >= 5 target-user interviews, documented alternatives (Public_Inventory_Tracker/Inventarium/OpenLIMS), >= 1 pilot tester, and 1-page problem brief before starting.'
  },
  {
    id: 'postmvp-sheetguard',
    name: 'SheetGuard — Spreadsheet/CSV Validation Assistant (Placeholder)',
    kind: 'blocked_placeholder',
    targetUsers: 'Data analysts, operations teams, and spreadsheet-heavy SMEs',
    problemStatement: 'Unvalidated hypothesis: analysts repeatedly spend manual time catching missing values, schema drift, and duplicates in CSV/XLSX workbooks.',
    status: 'blocked_mvp',
    isBlockedPlaceholder: true,
    interviewCount: 0,
    pilotTesterCount: 0,
    competitorsDocumented: false,
    hasProblemBrief: false,
    validationEvidence: 'Blocked unvalidated placeholder (PRD §8.5). Zero user interviews conducted.',
    gatingCriteria: 'Requires >= 5 target-user interviews, documented competitors (CSVLint/Data Quality Toolkit), >= 1 pilot tester, and 1-page problem brief before starting.'
  }
];

export const SEED_CREDENTIALS_SPEC = [
  {
    id: 'cred-coursera-shortlist',
    provider: 'Coursera',
    name: 'Coursera Specialization (Use existing paid subscription ONLY)',
    roleAlignment: 'Data Analytics / Applied ML / Backend',
    costModel: 'subscription',
    examCostNote: 'Covered only if included in user active Coursera subscription; Reddit (r/dataanalyst, r/programming) notes Coursera certs only help when paired with live portfolio projects.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://www.coursera.org/courseraplus',
    verificationStatus: 'unverified',
    isHighSignal: true,
    notes: 'Only paid platform allowed (user already holds subscription). Avoid standalone generic courses without project proof.'
  },
  {
    id: 'cred-anthropic-academy',
    provider: 'Anthropic Academy',
    name: 'Anthropic MCP, Claude Code & Agentic Workflows (100% Unpaid / Free)',
    roleAlignment: 'Applied AI Engineering / Backend Tooling',
    costModel: 'conditional',
    examCostNote: 'Free official courses & completion certificates on anthropic.skilljar.com / Claude Academy (zero card/subscription required; cited on Reddit r/ClaudeAI & r/learnmachinelearning).',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://anthropic.skilljar.com',
    verificationStatus: 'unverified',
    isHighSignal: true,
    notes: 'Verify free certificate availability directly at enrollment; prioritize MCP & Claude Code developer tracks.'
  },
  {
    id: 'cred-kaggle-learn',
    provider: 'Kaggle Learn',
    name: 'Kaggle Learn Micro-Courses (Python, SQL, Pandas, Intro ML — Unpaid)',
    roleAlignment: 'Data Analytics / Data Engineering / Applied ML',
    costModel: 'conditional',
    examCostNote: 'Unpaid hands-on courses with completion badges (Reddit r/dataanalyst recommends Kaggle Learn for quick practical SQL/Pandas syntax alongside real notebooks).',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://www.kaggle.com/learn',
    verificationStatus: 'unverified',
    isHighSignal: true,
    notes: 'Always free tier — zero paid upgrades needed.'
  },
  {
    id: 'cred-ms-applied-skills',
    provider: 'Microsoft',
    name: 'Microsoft Applied Skills (Free Scenario Assessment Only)',
    roleAlignment: 'Backend / Azure / Data Engineering',
    costModel: 'conditional',
    examCostNote: 'Task-based assessment advertised free on Microsoft Learn / AI Odyssey; verify assessment remains free before starting and skip paid role-based vendor exams.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://learn.microsoft.com/en-us/credentials/applied-skills',
    verificationStatus: 'unverified',
    isHighSignal: false,
    notes: 'Take ONLY the free Applied Skills interactive assessments.'
  },
  {
    id: 'cred-ibm-skillsbuild',
    provider: 'IBM SkillsBuild',
    name: 'IBM SkillsBuild Digital Credentials (Free Tier Only)',
    roleAlignment: 'Data / Cloud / Core IT Fundamentals',
    costModel: 'conditional',
    examCostNote: 'Free digital credentials without listed fee; verify audience eligibility and skip any paid external Coursera/edX upsells.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://skillsbuild.org/digital-credentials',
    verificationStatus: 'unverified',
    isHighSignal: false,
    notes: 'Reddit consensus: skip badge collecting; complete at most 1–2 fundamentals if needed.'
  },
  {
    id: 'cred-aws-educate',
    provider: 'AWS',
    name: 'AWS Educate / Skill Builder (Free Tier Only — Skip Paid Exams)',
    roleAlignment: 'Cloud / DevOps / Backend',
    costModel: 'conditional',
    examCostNote: 'Use free Skill Builder courses & AWS Educate foundational badges ONLY. Paid Skill Builder subscriptions and AWS certification exams are excluded per user budget rule.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://skillbuilder.aws/',
    verificationStatus: 'unverified',
    isHighSignal: false,
    notes: 'Reddit r/programming notes cloud knowledge + live deployed project > unpaid entry badges.'
  }
];

/**
 * Evaluates whether a Project satisfies ALL 12 PRD §8.2 Portfolio-Ready items
 * plus explicit security/confidentiality review.
 */
export function evaluatePortfolioReadiness(project = {}) {
  const checklist = project.checklist || {};
  const missingKeys = [];
  const missingLabels = [];

  for (const item of PORTFOLIO_CHECKLIST_ITEMS) {
    if (checklist[item.key] !== true) {
      missingKeys.push(item.key);
      missingLabels.push(item.label);
    }
  }

  const blockers = [];
  if (project.hasConfidentialDataWarning && !project.privacyReviewed) {
    blockers.push('Confidential/TSDPL data warning requires explicit privacy & sanitization sign-off.');
  }
  if (missingKeys.length > 0) {
    blockers.push(`${missingKeys.length} of ${PORTFOLIO_CHECKLIST_ITEMS.length} Portfolio-Ready checklist items remain incomplete.`);
  }

  return {
    ready: missingKeys.length === 0 && (!project.hasConfidentialDataWarning || Boolean(project.privacyReviewed)),
    completedCount: PORTFOLIO_CHECKLIST_ITEMS.length - missingKeys.length,
    totalCount: PORTFOLIO_CHECKLIST_ITEMS.length,
    missingKeys,
    missingLabels,
    blockers
  };
}

export function transitionProjectStatusInDraft(draft, projectId, nextStatus) {
  if (!draft || !Array.isArray(draft.projects)) return { ok: false, error: 'Projects list unavailable' };
  const project = draft.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Project not found' };

  if (nextStatus === 'Portfolio ready') {
    const evalRes = evaluatePortfolioReadiness(project);
    if (!evalRes.ready) {
      return {
        ok: false,
        error: evalRes.blockers.join(' '),
        evalRes
      };
    }
  }

  project.status = nextStatus;
  project.lastAuditedAt = new Date().toISOString();
  return { ok: true, project };
}

export function toggleProjectChecklistItemInDraft(draft, projectId, key) {
  if (!draft || !Array.isArray(draft.projects)) return null;
  const project = draft.projects.find((p) => p.id === projectId);
  if (!project) return null;
  if (!project.checklist || typeof project.checklist !== 'object') project.checklist = {};
  const nextVal = !project.checklist[key];
  project.checklist[key] = nextVal;
  if (key === 'securityPrivacyReview') {
    project.privacyReviewed = nextVal;
  }
  // If user unchecks a required item while status was Portfolio ready, demote to Deployed/Audit honestly
  if (!nextVal && project.status === 'Portfolio ready') {
    project.status = project.demoUrl ? 'Deployed' : 'Testing';
  }
  return project;
}

export function mergeSeedProjectsInDraft(draft) {
  if (!draft) return 0;
  if (!Array.isArray(draft.projects)) draft.projects = [];
  const existingNames = new Set(draft.projects.map((p) => String(p.name || '').trim().toLowerCase()));
  let added = 0;
  for (const spec of SEED_PROJECTS_SPEC) {
    if (!existingNames.has(spec.name.toLowerCase())) {
      draft.projects.push(
        createProject({
          id: createStableId('proj', spec.name),
          ...spec,
          status: 'Audit',
          privacyReviewed: false,
          checklist: {}
        })
      );
      added += 1;
    }
  }
  return added;
}

export function upsertProjectMilestoneInDraft(draft, payload = {}) {
  if (!draft) return null;
  if (!Array.isArray(draft.projectMilestones)) draft.projectMilestones = [];
  const nowIso = new Date().toISOString();
  const idx = payload.id ? draft.projectMilestones.findIndex((m) => m.id === payload.id) : -1;
  if (idx >= 0) {
    draft.projectMilestones[idx] = {
      ...draft.projectMilestones[idx],
      ...payload,
      completedAt:
        payload.status === 'completed'
          ? draft.projectMilestones[idx].completedAt || nowIso
          : payload.status === 'pending'
            ? null
            : draft.projectMilestones[idx].completedAt
    };
    return draft.projectMilestones[idx];
  }
  const created = createProjectMilestone(payload);
  draft.projectMilestones.push(created);
  return created;
}

export function toggleProjectMilestoneInDraft(draft, milestoneId, nowIso = new Date().toISOString()) {
  if (!draft || !Array.isArray(draft.projectMilestones)) return null;
  const m = draft.projectMilestones.find((x) => x.id === milestoneId);
  if (!m) return null;
  const nextDone = m.status !== 'completed';
  m.status = nextDone ? 'completed' : 'pending';
  m.completedAt = nextDone ? nowIso : null;
  return m;
}

export function evaluatePostMvpGate(idea = {}) {
  const interviews = Number(idea.interviewCount) || 0;
  const pilots = Number(idea.pilotTesterCount) || 0;
  const hasCompetitors = Boolean(idea.competitorsDocumented);
  const hasBrief = Boolean(idea.hasProblemBrief);

  const missing = [];
  if (interviews < 5) missing.push(`${interviews}/5 user interviews`);
  if (!hasCompetitors) missing.push('competitors/alternatives undocumented');
  if (pilots < 1) missing.push(`${pilots}/1 pilot tester`);
  if (!hasBrief) missing.push('1-page problem brief missing');

  return {
    canUnblock: missing.length === 0,
    missing
  };
}

export function mergeSeedCredentialsInDraft(draft) {
  if (!draft) return 0;
  if (!Array.isArray(draft.credentials)) draft.credentials = [];
  const existingIds = new Set(draft.credentials.map((c) => c.id));
  const existingKeys = new Set(
    draft.credentials.map((c) => `${String(c.provider || '').toLowerCase()}::${String(c.name || '').toLowerCase()}`)
  );
  let added = 0;
  for (const spec of SEED_CREDENTIALS_SPEC) {
    const key = `${spec.provider.toLowerCase()}::${spec.name.toLowerCase()}`;
    if (!existingIds.has(spec.id) && !existingKeys.has(key)) {
      draft.credentials.push(createCredential(spec));
      added += 1;
    }
  }
  return added;
}

export function markCredentialVerificationInDraft(draft, credentialId, { verificationStatus = 'verified', verifiedDate = new Date().toISOString().slice(0, 10), notes = '' } = {}) {
  if (!draft || !Array.isArray(draft.credentials)) return null;
  const cred = draft.credentials.find((c) => c.id === credentialId);
  if (!cred) return null;
  cred.verificationStatus = verificationStatus;
  cred.verifiedDate = verificationStatus === 'verified' ? verifiedDate : null;
  cred.lastCheckedAt = new Date().toISOString();
  if (notes) {
    cred.notes = cred.notes ? `${cred.notes}\n${notes}` : notes;
  }
  return cred;
}

export function evaluateProjectDecisionScore(project = {}) {
  const hasFileEvidence = Boolean(project.hasAuditedFiles || project.lastAuditedAt || (project.commitCount && project.commitCount > 0));
  if (!hasFileEvidence) {
    return {
      hasEnoughData: false,
      score: null,
      label: 'Not enough data',
      reasons: ['Repository files have not been audited yet — inspect README, tests, and code before relying on a score.']
    };
  }
  const reasons = [];
  let score = 0;
  if (project.liveUrl || project.demoUrl) {
    score += 25;
    reasons.push(`Deployed URL present (${project.liveUrl || project.demoUrl})`);
  }
  if (Number(project.commitCount) >= 10) {
    score += 25;
    reasons.push(`${project.commitCount} commits show sustained development`);
  }
  if (project.checklist?.readme || project.checklist?.reproducibleSetup) {
    score += 15;
    reasons.push('README/setup verified');
  }
  if (project.checklist?.tests) {
    score += 15;
    reasons.push('Automated tests verified');
  }
  if ((project.targetRoleAlignment || []).length > 0) {
    score += 20;
    reasons.push(`Role fit: ${(project.targetRoleAlignment || []).join(', ')}`);
  }
  if (project.hasConfidentialDataWarning && !project.privacyReviewed) {
    reasons.push('Risk: confidential/secrets check pending');
  }
  if (Number(project.sizeKb) > 20000) {
    reasons.push(`Risk: oversized repo (~${Math.round(Number(project.sizeKb) / 1024)} MB — check committed data/binaries)`);
  }
  return {
    hasEnoughData: true,
    score: Math.min(100, score),
    label: `${Math.min(100, score)}/100`,
    reasons
  };
}

export async function fetchGithubReposForUser(
  username = 'asg-7',
  { fetchImpl = globalThis.fetch, etag = null } = {}
) {
  const cleanUser = String(username || 'asg-7').trim();
  const headers = { Accept: 'application/vnd.github+json' };
  if (etag) headers['If-None-Match'] = etag;
  try {
    const resp = await fetchImpl(
      `https://api.github.com/users/${encodeURIComponent(cleanUser)}/repos?per_page=100&sort=pushed`,
      { headers }
    );
    if (resp.status === 304) {
      return { ok: true, notModified: true, etag, repos: [] };
    }
    if (resp.status === 403 || resp.status === 429) {
      return {
        ok: false,
        rateLimited: true,
        error: 'GitHub public API rate limit reached (60 req/hr unauthenticated). Cached project data preserved; use Snapshot fallback or retry later.'
      };
    }
    if (!resp.ok) {
      return { ok: false, error: `GitHub API returned HTTP ${resp.status}.` };
    }
    const rawRepos = await resp.json();
    const nextEtag = resp.headers?.get?.('etag') || etag;
    const repos = (Array.isArray(rawRepos) ? rawRepos : [])
      .filter((r) => !r.fork && !r.archived)
      .map((r) => ({
        source: 'github',
        githubFullName: r.full_name,
        name: r.name,
        repoUrl: r.html_url,
        liveUrl: r.homepage || '',
        demoUrl: r.homepage || '',
        description: r.description || '',
        primaryLanguage: r.language || '',
        createdAt: r.created_at ? r.created_at.slice(0, 10) : null,
        lastPushAt: r.pushed_at ? r.pushed_at.slice(0, 10) : null,
        sizeKb: Number(r.size) || 0,
        visibility: r.private ? 'private' : 'public'
      }));
    return {
      ok: true,
      etag: nextEtag,
      repos,
      syncedAt: new Date().toISOString()
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Unable to reach GitHub public REST API.' };
  }
}

export function mergeGithubReposInDraft(draft, incomingRepos = [], { nowIso = new Date().toISOString() } = {}) {
  if (!draft) return { added: 0, updated: 0, results: [] };
  if (!Array.isArray(draft.projects)) draft.projects = [];

  const snapshotByName = new Map(
    ASG7_GITHUB_REPOS_SNAPSHOT.map((s) => [s.name.toLowerCase(), s])
  );

  let added = 0;
  let updated = 0;
  const results = [];

  for (const repo of incomingRepos || []) {
    const fullLower = String(repo.githubFullName || '').toLowerCase();
    const urlLower = String(repo.repoUrl || (fullLower ? `https://github.com/${repo.githubFullName}` : '')).toLowerCase();
    const nameLower = String(repo.name || '').trim().toLowerCase();
    const snap = snapshotByName.get(nameLower) || {};

    const existing = draft.projects.find(
      (p) =>
        (fullLower && String(p.githubFullName || '').toLowerCase() === fullLower) ||
        (urlLower && String(p.repoUrl || '').toLowerCase() === urlLower) ||
        String(p.name || '').trim().toLowerCase() === nameLower
    );

    const repoUrl = repo.repoUrl || (repo.githubFullName ? `https://github.com/${repo.githubFullName}` : '');
    const liveUrl = repo.liveUrl || repo.demoUrl || snap.liveUrl || '';
    const sizeKb = repo.sizeKb ?? snap.sizeKb ?? null;

    if (!existing) {
      const created = createProject({
        id: createStableId('proj', repo.githubFullName || repoUrl || repo.name),
        source: 'github',
        githubFullName: repo.githubFullName || `asg-7/${repo.name}`,
        name: repo.name,
        repoUrl,
        demoUrl: liveUrl,
        liveUrl,
        description: repo.description || snap.decisionReason || '',
        primaryLanguage: repo.primaryLanguage || snap.primaryLanguage || '',
        techStack: repo.primaryLanguage ? [repo.primaryLanguage] : snap.primaryLanguage ? [snap.primaryLanguage] : [],
        priorityGroup: snap.priorityGroup || 'second',
        status: 'Audit',
        tier: repo.tier ?? snap.tier ?? null,
        decision: repo.decision || snap.decision || 'unreviewed',
        decisionReason: repo.decisionReason || snap.decisionReason || '',
        targetRoleAlignment: repo.targetRoleAlignment || snap.targetRoleAlignment || [],
        learningSubjects: repo.learningSubjects || snap.learningSubjects || [],
        hasConfidentialDataWarning: Boolean(repo.hasConfidentialDataWarning ?? snap.hasConfidentialDataWarning),
        hasAuditedFiles: Boolean(repo.hasAuditedFiles ?? snap.hasAuditedFiles),
        visibility: repo.visibility || 'public',
        createdAt: repo.createdAt || snap.createdAt || null,
        lastPushAt: repo.lastPushAt || snap.lastPushAt || null,
        sizeKb,
        commitCount: repo.commitCount ?? snap.commitCount ?? null,
        lastSyncedAt: nowIso
      });
      draft.projects.push(created);
      added += 1;
      results.push({ name: created.name, action: 'added' });
    } else {
      // Idempotent additive update: update GitHub metadata ONLY; preserve user decision, status, notes, checklist
      existing.source = existing.source || 'github';
      existing.githubFullName = existing.githubFullName || repo.githubFullName || `asg-7/${repo.name}`;
      if (repoUrl && !existing.repoUrl) existing.repoUrl = repoUrl;
      if (liveUrl) {
        existing.liveUrl = liveUrl;
        if (!existing.demoUrl) existing.demoUrl = liveUrl;
      }
      if (repo.primaryLanguage) existing.primaryLanguage = repo.primaryLanguage;
      if (repo.createdAt) existing.createdAt = repo.createdAt;
      if (repo.lastPushAt) existing.lastPushAt = repo.lastPushAt;
      if (sizeKb !== null) existing.sizeKb = sizeKb;
      if (repo.commitCount !== undefined && repo.commitCount !== null) existing.commitCount = repo.commitCount;
      if (!existing.tier && (repo.tier || snap.tier)) existing.tier = repo.tier || snap.tier;
      if ((!existing.decision || existing.decision === 'unreviewed') && (repo.decision || snap.decision)) {
        existing.decision = repo.decision || snap.decision;
        existing.decisionReason = existing.decisionReason || repo.decisionReason || snap.decisionReason || '';
      }
      existing.visibility = repo.visibility || existing.visibility || 'public';
      existing.lastSyncedAt = nowIso;
      updated += 1;
      results.push({ name: existing.name, action: 'updated' });
    }
  }

  return { added, updated, results };
}
