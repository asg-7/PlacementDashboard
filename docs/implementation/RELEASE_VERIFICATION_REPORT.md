# Unit 12 Release Verification & Handover Report — Placement OS 2027

**Release Branch:** `placement-os-2027-overhaul`  
**Verification Date:** `2026-12-05`  
**Schema Version:** `2027.3`

---

## 1. PRD §14 Acceptance Criteria Matrix (All 19 Criteria)

| # | PRD §14 Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Real job records show source references and freshness | **PASS** | `createJob` (`canonicalModel.js`) stores `sources[]`, `posted_date`, `discovered_date`, `last_checked_date`, `last_confirmed_active_date`; rendered in `JobsView.jsx`. |
| 2 | Top 10 jobs today ranks opportunities with explainable scores | **PASS** | `buildTop10JobsToday` (`jobScoring.js`) + `Top10JobsPanel.jsx` + `tests/unit/top10ScoringAndPrep.test.js` + `tests/e2e/top10-and-prep.spec.js`. |
| 3 | Applied/not-applied status visible & applied jobs never recommended again | **PASS** | `confirmExternalSubmissionInDraft` (`applicationPipeline.js`) syncs both `Application` and `Job`; `Top10JobsPanel` excludes `Applied`, `Rejected`, `Withdrawn`, `Closed`, `Expired`, `Senior`, and ineligible jobs; verified in `applicationPipeline.test.jsx` & `applications-pipeline.spec.js`. |
| 4 | Job cards link to role-specific Gate 2 prep | **PASS** | `buildRolePrepChecklist` (`rolePrep.js`) & `RolePrepPanel.jsx` link into `#/dsa?topic=...` and `#/learning?topic=...`; verified in `top10-and-prep.spec.js`. |
| 5 | URL intake uses safe serverless helper where available, with paste/rule-based fallback | **PASS (Host-dependent for live fetch)** | Single serverless helper `api/fetch-job.js` validates public URLs and blocks private IPs & gated domains; local dev/static environments fall back gracefully to Paste JD & Manual Entry (`urlIntake.js`, `job-intake.spec.js`). |
| 6 | 20+ classifier fixtures run and pass | **PASS** | 22 labelled fixtures in `tests/fixtures/job_classifier_tests.json` executed and passing in `tests/unit/jobIntakeAndClassifier.test.js`. |
| 7 | Company seed registry has 30–50 candidates, exact provenance & per-company status; no guessed verified slugs | **PASS** | 44 entries in `data/companies.seed.json` (`8 verified_active`, `29 manual_only`, `5 unverified`, `2 failed`) documented in `COMPANY_REGISTRY_REPORT.md` and validated in `companyRegistryAndAdapters.test.js`. |
| 8 | Scheduled feed is read-only and merges by canonical ID without overwriting user data | **PASS** | `.github/workflows/fetch-jobs.yml` (`30 1 * * *`) writes `/data/jobs_feed.json`; `mergeFeedSnapshotIntoState` preserves `JOB_USER_OWNED_FIELDS` and application history (`deduplicationAndRefresh.test.js`, `feed-refresh.spec.js`). |
| 9 | Failed sources and partial refresh are visible | **PASS** | `JobsView` Source Health tab, `TodayView` feed summary, `ConnectionsShellView` matrix & failure log surface healthy vs failed counts and errors (`connectionsAndSecurity.test.jsx`). |
| 10 | Duplicate jobs do not create duplicate opportunities | **PASS** | 5-tier deduplication (`jobDeduplication.js`) + `possible_duplicate` manual review banner (`deduplicationAndRefresh.test.js`). |
| 11 | Application history persists | **PASS** | Full pipeline stages, `statusHistory`, assessments, interviews, offers, and reapplication linkage persist across reloads (`applications-pipeline.spec.js`, `applicationPipeline.test.jsx`). |
| 12 | JSON export and restore round-trip works; backup reminder/last-backup status works | **PASS** | `backupRestore.js` diff preview + conflict guard + future-version rejection + >48h / >=10 mutations banner (`canonicalDataAndBackup.test.js`, `backup-restore.spec.js`). |
| 13 | Solved DSA problems remain solved and revisions update existing records | **PASS** | `logDsaAttemptInDraft`, `completeRevisionInDraft`, and `applyBackupRestore` protect solved mastery monotonically (`learningAndDsa.test.js`). |
| 14 | Pattern map shows solved/unsolved/weak with stated denominator rules | **PASS** | `computePatternHealthMap` (`learningAndDsa.js`) & `DsaShellView.jsx` enforce 14 patterns, `Weak` threshold (`>=2` attempted & `<50%` independent OR `>=2` overdue revisions), and transparent denominators (`learningAndDsa.test.js`, `learning-and-dsa.spec.js`). |
| 15 | Playlist per-video progress persists after metadata re-sync; no watch-history sync claim | **PASS (API key host-dependent)** | `upsertPlaylistAndMergeVideosInDraft` preserves completed checkboxes across refreshes; `YOUTUBE_API_KEY` server-side support with manual video fallback tested in `learningAndDsa.test.js` & `learning-and-dsa.spec.js`. |
| 16 | Projects and milestones persist | **PASS** | 12-item Portfolio-Ready gate, confidentiality flags, milestone CRUD, and Post-MVP isolation (`LabLedger`/`SheetGuard`) verified in `projectsAndCredentials.test.js` & `projects-and-credentials.spec.js`. |
| 17 | Today dashboard works on mobile | **PASS** | `TodayView.jsx` & all 7 primary routes verified at `375x812` mobile viewport and `1280x800` desktop with zero horizontal overflow (`connections-and-a11y.spec.js`, `today-dashboard.spec.js`). |
| 18 | No fake jobs, salary figures, credentials, integrations or application submissions | **PASS** | Verified across `TodayView` empty state, `ConnectionsShellView` manual labels, `ApplyConfirmationDialog` submission confirmation, `ProjectsShellView` credentials `unverified` defaults, and `jobs` salary `undisclosed` guards. |
| 19 | Known limitations and source failures are documented | **PASS** | Documented in `README.md`, `COMPANY_REGISTRY_REPORT.md`, `ConnectionsShellView.jsx`, and Section 5 below. |

---

## 2. End-to-End Workflows (Unit 12 Task A Journeys 1–15)

| Journey | Verification Coverage |
|---|---|
| 1. Discover public job → normalize → classify → feed | `tests/unit/companyRegistryAndAdapters.test.js`, `tests/unit/jobIntakeAndClassifier.test.js` |
| 2. Paste URL → fetch or fallback → user reviews parsed fields | `tests/e2e/job-intake.spec.js` |
| 3. Same requisition across sources → 1 canonical job, multiple sources | `tests/unit/deduplicationAndRefresh.test.js` |
| 4. Open external apply URL → status unchanged until confirmed | `tests/unit/applicationPipeline.test.jsx`, `tests/e2e/applications-pipeline.spec.js` |
| 5. Confirm application → leaves Top 10 & stays in Applied history | `tests/unit/applicationPipeline.test.jsx`, `tests/e2e/applications-pipeline.spec.js` |
| 6. Refresh jobs → applied/saved/rejected status, notes & history untouched | `tests/unit/applicationPipeline.test.jsx`, `tests/e2e/feed-refresh.spec.js` |
| 7. Job closes → retained in history, excluded from Top 10 | `tests/unit/deduplicationAndRefresh.test.js`, `tests/unit/top10ScoringAndPrep.test.js` |
| 8. Top 10 → score explanation → role prep → Gate 2 topic | `tests/e2e/top10-and-prep.spec.js` |
| 9–10. Solve DSA independently → pattern updates → re-solve with hint/viewed solution | `tests/unit/learningAndDsa.test.js`, `tests/e2e/learning-and-dsa.spec.js` |
| 11. Add playlist → metadata/fallback → local checkbox persists | `tests/unit/learningAndDsa.test.js`, `tests/e2e/learning-and-dsa.spec.js` |
| 12. Update project milestone → Portfolio-Ready checklist gating | `tests/unit/projectsAndCredentials.test.js`, `tests/e2e/projects-and-credentials.spec.js` |
| 13. Assessment / interview / milestone → Today Action Queue & completion propagation | `tests/unit/todayCoach.test.jsx`, `tests/e2e/today-dashboard.spec.js` |
| 14. Export JSON backup → wipe storage → preview diff → restore all entities | `tests/unit/canonicalDataAndBackup.test.js`, `tests/e2e/backup-restore.spec.js` |
| 15. Mobile viewport (`375x812`) & keyboard/Escape checks across all 7 routes | `tests/e2e/connections-and-a11y.spec.js`, `tests/e2e/shell-navigation.spec.js`, `tests/e2e/smoke.spec.js` |

---

## 3. Security & Resilience Verification

- **Secrets:** Static scan (`tests/unit/connectionsAndSecurity.test.jsx`) confirmed zero API keys, PATs, or `YOUTUBE_API_KEY` references in `src/`. `.gitignore` excludes `.env`, `.env.*`, `*.private.json`, and `placement-os-*.json`. `vite.config.js` leaves `sourcemap` disabled.
- **URL Validation & SSRF Defense (`api/fetch-job.js`, `tests/unit/releaseSecurityAudit.test.js`):** `validatePublicJobUrl` permits only `http:`/`https:`, rejects `localhost`, `127.0.0.1`, `::1`, RFC1918 private subnets (`10.x`, `172.16–31.x`, `192.168.x`), link-local `169.254.x.x`, and login-walled hosts (`linkedin.com`, `naukri.com`, `internshala.com`, `glassdoor.com`, `unstop.com`, `indeed.com`), checks redirects, enforces a `1 MB` payload ceiling and `10s` AbortController timeout.
- **XSS Prevention:** Scan across `src/` and `api/` confirmed zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval`, or `new Function`. Pasted job descriptions render strictly via escaped React JSX text nodes.
- **Destructive / Overwrite Protection:** JSON backup restore validates schema versions, previews conflicts/downgrades, and preserves existing progress unless user explicitly chooses overwrite.
- **Storage Quota Error Handling:** `saveState2027` (`storage.js`) catches `QuotaExceededError` and triggers export + 30-day orphaned JD pruning (`storageAndWorkflow.test.js`).
- **CI/Cron Permissions:** `.github/workflows/fetch-jobs.yml` scopes GitHub Actions token strictly to `permissions: contents: write`.

---

## 4. Integration Status Summary

### Verified Active Live ATS Feeds (8 — live-tested `2026-12-05`, static snapshot updated `2026-12-02`)
- **Greenhouse:** `Razorpay` (`razorpaysoftwareprivatelimited`), `Groww` (`groww`), `CloudSEK` (`cloudsek`)
- **Lever:** `CRED` (`cred`), `Meesho` (`meesho`), `Zeta` (`zeta`)
- **SmartRecruiters:** `Freshworks` (`Freshworks`)
- **Ashby:** `CodeRabbit` (`coderabbit`)

### Partial / Manual-Only / Unverified / Failed
- **Manual Capture Only (29 companies + job boards):** Custom/Workday company career portals plus LinkedIn, Naukri, Internshala, Unstop, Glassdoor.
- **Unverified (5):** Zoho, LatentView Analytics, American Express, Infosys, TCS (403/404/timeout during automated check; require manual check).
- **Failed (2):** `100ms` (HTTP 404 on `/careers` candidate URL `2026-12-05`), `6sense` (HTTP 410 `2026-12-05`).
- **Host-Dependent Serverless Features:** `/api/fetch-job` public URL fetch & `YOUTUBE_API_KEY` playlist API sync require deployment on Vercel (or serverless host) with `YOUTUBE_API_KEY` configured; manual fallbacks operate offline in all environments.

---

## 5. Known Limitations, Deployment & Rollback

- **Deployment Environment:** Built locally (`dist/`); not deployed to a live Vercel URL in this offline verification session. Deploy to Vercel with root `dist/` static build and `api/fetch-job.js` serverless route; configure optional `YOUTUBE_API_KEY` server-side if live playlist sync is desired.
- **Bundle Size:** Vite reports chunk size notice (`~596 kB` minified / `~162 kB` gzip) due to bundled JSON datasets for offline capability.
- **Rollback Procedure:**
  1. Export user JSON backup (`Header -> Export JSON` or `Settings`).
  2. Roll back git branch or Vercel deployment to previous tag/commit.
  3. Re-verify `npm run lint && npm run test && npm run build && npm run test:e2e`.
- **Recommended Post-MVP Work (Explicitly Deferred):**
  - Dynamic chunk splitting / lazy-loaded route bundles to drop bundle size under 500 kB.
  - Permissioned email job-alert parser & optional Codeforces API integration.
  - Discovery interviews (5+ users + pilot) before unblocking `LabLedger` or `SheetGuard`.
