import {
  createCredential,
  createProject,
  createProjectMilestone,
  createStableId
} from './canonicalModel.js';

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
    id: 'postmvp-data-pipeline-anomaly',
    name: 'Data Pipeline / Log Anomaly Monitor',
    kind: 'role_aligned_idea',
    targetUsers: 'Data Engineering & SRE teams monitoring ETL batch health',
    problemStatement: 'Detect silent schema drift, null spikes, and pipeline latency regressions early before downstream BI dashboards break.',
    status: 'post_mvp_backlog',
    isBlockedPlaceholder: false,
    interviewCount: 0,
    pilotTesterCount: 0,
    competitorsDocumented: false,
    hasProblemBrief: false,
    validationEvidence: 'Unvalidated post-MVP idea aligned with Data Engineering roles.',
    gatingCriteria: 'Keep outside 7-day MVP placement execution until existing top projects are Portfolio ready.'
  },
  {
    id: 'postmvp-resume-evidence-verifier',
    name: 'Placement / Resume Evidence Verifier',
    kind: 'role_aligned_idea',
    targetUsers: 'Final-year engineering candidates and mentors reviewing project bullets',
    problemStatement: 'Map every resume claim directly to verifiable code commits, schemas, tests, and honest metrics without inflating impact.',
    status: 'post_mvp_backlog',
    isBlockedPlaceholder: false,
    interviewCount: 0,
    pilotTesterCount: 0,
    competitorsDocumented: false,
    hasProblemBrief: false,
    validationEvidence: 'Unvalidated post-MVP idea aligned with Applied ML / Analytics roles.',
    gatingCriteria: 'Validate with user feedback after core placement pipeline is steady.'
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
    name: 'Coursera Specialization (Verify active subscription & included courses)',
    roleAlignment: 'Data Analytics / Applied ML / Backend',
    costModel: 'conditional',
    examCostNote: 'Candidate option only — subject to active user subscription and course inclusion; verify current billing before enrolling.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://www.coursera.org/courseraplus',
    verificationStatus: 'unverified',
    isHighSignal: true,
    notes: 'Use existing subscription first; prioritize 1 role-aligned specialization paired with a real project.'
  },
  {
    id: 'cred-ibm-skillsbuild',
    provider: 'IBM SkillsBuild',
    name: 'IBM SkillsBuild Digital Credentials',
    roleAlignment: 'Data / Cloud / Core IT Fundamentals',
    costModel: 'conditional',
    examCostNote: 'Selected digital credentials advertised without listed fee; verify specific badge audience & current terms before starting.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://skillsbuild.org/digital-credentials',
    verificationStatus: 'unverified',
    isHighSignal: false,
    notes: 'Select only high-relevance credentials; do not collect generic badges.'
  },
  {
    id: 'cred-gcp-student',
    provider: 'Google Cloud',
    name: 'Google Cloud Student Resources / Certificates',
    roleAlignment: 'Data Analytics / Data Engineering / Cloud',
    costModel: 'conditional',
    examCostNote: 'May require paid subscription unless covered by eligible institution/Career Launchpad; proctored exams may be separately paid. Recheck current fees.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://cloud.google.com/learn/certificates',
    verificationStatus: 'unverified',
    isHighSignal: true,
    notes: 'Check whether KIIT / Career Launchpad provides no-cost access before paying.'
  },
  {
    id: 'cred-ms-applied-skills',
    provider: 'Microsoft',
    name: 'Microsoft Applied Skills',
    roleAlignment: 'Backend / Azure / Data Engineering',
    costModel: 'conditional',
    examCostNote: 'Task-based assessment may be free on specific programmes; verify exact credential terms at enrollment.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://learn.microsoft.com/en-us/credentials/applied-skills',
    verificationStatus: 'unverified',
    isHighSignal: true,
    notes: 'Hands-on scenario assessment; strong complement to Azure/backend project work.'
  },
  {
    id: 'cred-aws-educate',
    provider: 'AWS',
    name: 'AWS Educate / Skill Builder Training Badges',
    roleAlignment: 'Cloud / DevOps / Backend',
    costModel: 'conditional',
    examCostNote: 'Some training badges are free; Skill Builder subscriptions and AWS certification exams are separately paid. Recheck current India fees.',
    eligibilityStatus: 'recheck_at_enrollment',
    enrollmentStatus: 'not_started',
    credentialUrl: 'https://skillbuilder.aws/',
    verificationStatus: 'unverified',
    isHighSignal: false,
    notes: 'Distinguish free learning badges from paid vendor proctored certifications.'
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
