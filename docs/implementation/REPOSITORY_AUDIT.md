# Repository Audit & Safety Baseline — Placement OS 2027

**Audit Date:** 2026-12-04  
**Unit:** UNIT 00 — Repository audit and safety baseline  
**Repository:** `https://github.com/asg-7/PlacementDashboard` (`c:\code\placementdashboard`)  
**Branch / Commit:** `placement-os-2027-overhaul` at `35dec64` (`feat(gate-2): verified ATS feeds, full eligibility engine & Gate 1 polish`)  
**Working Tree Status:** Clean before audit (`nothing to commit, working tree clean`)

---

## 1. Specification & Package Discrepancies Found

1. **Planning files location:** The Unit 00 prompt references `placement_os_2027_consolidated_prd_v2.md` ("511-line consolidated PRD") and `Placement_OS_2027_Implementation_Package.zip` (`PRD.md`, `DAY_1.md`–`DAY_7.md`, `companies.json`, `job_classifier_tests.json`, `resources.json`). Neither file is inside `c:\code\placementdashboard`. However, a sibling directory `C:\code\PLACEMENTDASHBOARDV2\` contains:
   - `Placement_OS_2027_PRD_v2.md` (815 lines, v2.0, planning date 4 December 2026)
   - `prompts/MASTER_INSTRUCTIONS.md` and `prompts/UNIT_00_REPOSITORY_AUDIT.md`–`UNIT_12_END_TO_END_RELEASE.md`
   - No `Placement_OS_2027_Implementation_Package.zip` or `DAY_1.md`–`DAY_7.md` files exist on disk in either directory.
   - **Recommended adaptation:** Use `C:\code\PLACEMENTDASHBOARDV2\Placement_OS_2027_PRD_v2.md` (plus the clarifications in `MASTER_INSTRUCTIONS.md`) as the functional source of truth, and preserve existing repo datasets in `data/` and `tests/fixtures/` unless superseded by approved units.
2. **Pre-existing overhaul commits:** The repository is already ahead of the legacy `main` branch on `placement-os-2027-overhaul` with two overhaul commits:
   - `f619548` (`feat(gate-1): implement Placement OS 2027 MVP`)
   - `35dec64` (`feat(gate-2): verified ATS feeds, full eligibility engine & Gate 1 polish`)
   As a result, a substantial Gate 1/Gate 2 MVP shell (`src/views/mvp/*`, `src/utils/*`, `scripts/fetch-jobs.mjs`, `data/*.json`) already exists, while legacy pre-overhaul files remain untouched on disk and excluded in `eslint.config.js`.

---

## 2. Stack, Tooling & Project Structure

- **Runtime / Build:** React `^18.3.1`, React DOM `^18.3.1`, Vite `^6.4.2`, ES modules (`"type": "module"` in `package.json`).
- **Package Manager:** `npm` (with `package-lock.json`).
- **Libraries:** `lz-string` (`^1.5.0`) for JD compression, `chart.js` (`^4.4.2`, used in legacy views; not used in `src/views/mvp/*`).
- **Testing & Lint:**
  - ESLint `^9.18.0` (`eslint.config.js`, flat config; legacy files ignored until Gate 3/4)
  - Vitest `^4.1.12` + `@testing-library/react` `^16.3.3` + `jsdom` `^29.1.1` (`vitest.config.js`)
  - Playwright `^1.65.2` (`playwright.config.js`, runs `npm run dev -- --host 127.0.0.1 --port 4173`)
- **Routing:** Client-side React state tab switching in `src/App.jsx` (`const [view, setView] = useState('today')`), no URL router (`react-router` is not installed).
  - Current primary nav tabs (`MVP_VIEWS`): `today`, `jobs`, `applications`, `outreach`, `preparation`, `opportunities`, `settings`.
  - Note: PRD v2.0 §10 / Unit 01 specifies `Today`, `Jobs`, `Applications`, `DSA`, `Learning`, `Projects`, `Connections` (with §10 also naming `Interviews`, `Analytics`, `Settings`). Mapping/unifying `MVP_VIEWS` cleanly without breaking current tabs will be addressed in Unit 01.
- **Persistence:** Browser `localStorage` under `STORAGE_KEY_2027 = 'placementOS.2027.v1'` (`src/utils/storage.js`), `schemaVersion: '2027.2'`. Static JSON datasets in `data/` are bundled at build time via ES imports in `src/App.jsx` and `src/utils/storage.js`.
- **Legacy Files Preserved on Disk (ignored by ESLint):**
  - `src/views/*.jsx` (16 legacy views including `DsaView.jsx`, `DSAPatternView.jsx`, `ProjectsView.jsx`, `YoutubeView.jsx`, `CertificationsView.jsx`, `MLRoadmap.jsx`, `SystemDesignView.jsx`, etc.)
  - `src/components/dsa/**`, `src/components/ml/**`, `src/components/cockpit/**` (except `ToastNotifier` is imported by `src/App.jsx` even though listed in `eslint.config.js` ignores)
  - `src/data/*.js` (`dsaMasterPlan.js`, `dsaPatterns.js`, `neetcode150.js`, `striverSheet.js`, `seed.js`, `mlResources.js`, `systemDesignData.js`, `honestResetData.js`, `gsData.js`, `dsaTopics.js`)
  - `src/hooks/useProgress.js`, `src/utils/localStorage_migrator.js`

---

## 3. Baseline Validation Results (Executed 2026-12-04)

All existing checks ran cleanly with zero edits to dependencies or code:

| Check | Command | Exit Code | Result |
|---|---|---|---|
| Lint | `npm run lint` | `0` | Passed cleanly (`eslint .`, note legacy paths are ignored in `eslint.config.js`) |
| Unit Tests | `npm run test` | `0` | Passed: 6 files, 54 tests (`eligibility.test.js` 9, `eligibilityGate2.test.js` 28, `csvAndQuality.test.js` 6, `feeds.test.js` 3, `storageAndWorkflow.test.js` 6, `workflowsUi.test.jsx` 2) |
| Production Build | `npm run build` | `0` | Built `dist/` in 872ms (`index.html`, `dist/assets/index-BxsTXAX2.css` 34.07 kB, `dist/assets/index-DzcluEpB.js` 743.14 kB; Vite chunk-size warning >500 kB due to bundled `data/jobs.feed.json`) |
| E2E Smoke Tests | `npm run test:e2e` | `0` | Passed: 6/6 Playwright tests in 13.8s (`tests/e2e/smoke.spec.js`, Chromium desktop + 375×812 mobile check) |

**Pre-existing baseline observations (non-failing but important):**
1. Production JS bundle is `743.14 kB` (`144.59 kB` gzip) because `data/jobs.feed.json` (3,351 lines / 88 jobs) is imported directly in `src/App.jsx` and `src/utils/storage.js` rather than fetched as a separate static asset from `public/`.
2. `src/components/cockpit/ToastNotifier.jsx` is actively imported by `src/App.jsx` even though it is listed in `eslint.config.js` `ignores`.
3. `JobsView` subtab `health` reads static build-time imports of `data/source-health.json` and `data/failed-fetches.json`; `Reload Dataset` re-merges the bundled `jobsFeed` rather than fetching live updated `public/` JSON unless rebuilt/deployed.

---

## 4. Current State of Product Areas

1. **Jobs (`src/views/mvp/JobsView.jsx`, `src/utils/eligibility.js`, `src/utils/feeds.js`):**
   - Supports manual job capture (`company`, `title`, `url`, `description`, `location`, `workMode`, `employmentType`, `salaryStatus`, `salaryRange`, `deadline`, `source`, `joiningAfterGraduation`, `notes`), eligibility evaluation (`evaluateGate2Eligibility`), role-lane inference (`inferRoleLane`), JD compression (`LZString`), external benchmark notes kept separate from salary, and promotion to Applications (`Save to Applications`).
   - **Gaps vs. PRD v2.0:** No URL auto-fetch serverless helper (manual URL/text entry only); eligibility labels (`likely_eligible`, `unclear`, `likely_ineligible`, `not_eligible`) do not include `eligible`, `senior`, `internship_ppo_verified`, `internship_ppo_unclear`; `Top 10 jobs today` 0–100 explainable scoring & role-specific Gate 2 prep panels are absent; duplicate detection is basic URL + `company::title::location` without ATS requisition ID hierarchy or `possible_duplicate` review queue; `jobs.feed.json` is imported at build time rather than served as a read-only runtime feed JSON.
2. **Applications (`src/views/mvp/ApplicationsView.jsx`, `src/utils/quality.js`):**
   - Working CRUD for applications, status transitions (`APPLICATION_STATUSES`), Offer-received banner + pause new apps (`pauseApplicationsUntil`), basic offer details modal (`ctc`, `fixedPay`, `variablePay`, `joiningDate`, `location`, `responseDeadline`), CSV import/export (note: PRD §3.4 defers CSV import to post-MVP, though it is already implemented here).
   - **Immediate Day 1 Usability Verified:** Users can immediately add a job in `Jobs` and click `Save to Applications`, or add/edit an application directly in `Applications`. Opening `Open URL` does **not** auto-mark an application as `Applied`.
   - **Gaps vs. PRD v2.0:** No explicit "Did you submit this application?" confirmation prompt after opening an apply link; missing separate `Assessment`, `Interview`, and `Internship/PPO` evidence tracking (`Documented` / `Credible but incomplete` / `Unverified` / `No PPO pathway`); `APPLICATION_STATUSES` differs slightly from PRD §6.1 (`To review`, `Ready to apply`, `Assessment`, `HR / final round`, `Accepted`, `Closed`, `No response`).
3. **Today (`src/views/mvp/TodayView.jsx`):**
   - Uses persisted state only (no fake hardcoded metrics). Computes weekly progress, follow-ups due, next 3 actions, open study tasks, milestone checkpoints, >48h welcome-back banner, and export reminder.
   - **Gaps vs. PRD v2.0:** Export reminder in `shouldShowExportReminder` currently triggers after **7 days** (or never exported), whereas PRD / `MASTER_INSTRUCTIONS.md` requires **>48 hours OR 10+ new mutations**. Weekly targets default to `40` apps / `25` outreach / `15` DSA (vs. PRD §9.2 `15–20` quality apps / `5–10` outreach / `10–15` DSA). No daily 5.5h time-split block or logged time, no Top 10 Jobs Today list, no due DSA revisions / project milestones.
4. **DSA & Learning (`src/views/mvp/PreparationView.jsx`, legacy `src/views/DsaView.jsx`, `DSAPatternView.jsx`, `YoutubeView.jsx`):**
   - MVP `PreparationView.jsx` only has a 25m study timer, quick `dsaLogs` form (`independent` boolean, `solve`/`revision`), study tasks, and minimum-day action log.
   - Rich legacy DSA/ML/YouTube views exist in `src/views/` and `src/data/` (`neetcode150.js`, `striverSheet.js`, `dsaPatterns.js`, `dsaMasterPlan.js`, `mlResources.js`, `systemDesignData.js`), not wired into `src/App.jsx`.
   - **Gaps vs. PRD v2.0:** MVP has no canonical `DSAProblem`/`DSAAttempt` history (`Independent` / `Hint used` / `Viewed solution`), no interactive 14-pattern map with weak-pattern math, no spaced-repetition revision intervals (`1, 3, 7, 14` days), no beginner-first multi-subject Learning roadmap, and no YouTube playlist metadata import + per-video local checklist.
5. **Projects & Credentials:**
   - Absent from MVP shell (`src/App.jsx`). Legacy `ProjectsView.jsx` and `CertificationsView.jsx` exist on disk but are unmounted and use legacy `placementOS.v2` data.
6. **Connections & Company Registry (`JobsView.jsx` subtabs + `data/companies.seed.json`):**
   - `data/companies.seed.json` has 31 companies with `ats_type` (`greenhouse`, `lever`, `smartrecruiters`, `deep_link_only`, `blocked_or_unverified`, `unknown`), `last_verified`, and `notes`.
   - Live ATS fetchers exist in `scripts/fetch-jobs.mjs` for 6 verified companies (Freshworks SmartRecruiters, Razorpay/Groww Greenhouse, CRED/Meesho/Zeta Lever) outputting `data/jobs.feed.json` (88 jobs), `data/source-health.json`, and `data/failed-fetches.json`.
   - **Gaps vs. PRD v2.0:** Not surfaced as a top-level `Connections` view covering URL/text capture, YouTube Data API v3, serverless helper, scheduled refresh, and backup/restore health. `companies.seed.json` has 31 entries using legacy schema (`ats_type`, `ats_identifier`, `notes`) rather than PRD §5.12 fields (`cities`, `ats_board_slug`, `test_status`, etc.) and lacks Bengaluru/Hyderabad city validation on several entries.
7. **Backup & Restore (`src/views/mvp/SettingsView.jsx`, `src/utils/storage.js`):**
   - JSON export (`Export JSON` in header and Settings) and JSON import (`2027.*` full replace or legacy `placementOS.v2` migration) exist, plus legacy key detection and `placementOS.legacy_backup.v1` snapshot.
   - **Gaps vs. PRD v2.0:** Restoring a `2027.*` JSON file performs a direct `setState(parsed)` overwrite without a diff/conflict preview, merge option, overwrite confirmation, or import report. Unknown future schema versions are not explicitly rejected with an error. Backup reminder lacks the 48h / 10-mutation trigger.

---

## 5. Secrets, Security & Deployment Constraints

- **Secrets check:** Searched `src/`, `scripts/`, and `.github/` — zero API keys, tokens, passwords, or `.env` files are present in the repo or frontend bundle. `.gitignore` excludes `.env`, `.env.*`, `*.private.json`, `placement-os-*.json`, and `backups/`.
- **GitHub Actions (`.github/workflows/`):**
  - `ci.yml`: Runs `npm ci`, `npm run lint`, `npm run test`, Playwright Chromium `npm run test:e2e`, and `npm run build` on `main` and `placement-os-2027-overhaul`.
  - `fetch-jobs.yml`: Scheduled `cron: '0 */6 * * *'` + `workflow_dispatch` with `permissions: contents: write`. Runs `node scripts/fetch-jobs.mjs` and commits `data/jobs.feed.json`, `data/source-health.json`, `data/failed-fetches.json` directly to the repo.
- **Deployment / Serverless Constraints:**
  - `PLACEMENT_DASHBOARD_README.md` (701 lines) documents the pre-overhaul June 2026 dashboard (40 companies, 17 hackathons, LeetCode syncer, 30-week war plan) rather than the current `placement-os-2027-overhaul` MVP in `src/views/mvp/*`. It will need updating in Unit 12.
  - No `vercel.json`, `netlify.toml`, `api/` directory, or serverless runtime config exists in the repository.
  - Because `vite.config.js` builds a pure static SPA (`dist/`), if hosted on GitHub Pages or static hosting without serverless functions, URL fetching (`PRD §5.9`) and YouTube Data API v3 (`PRD §7.7`) cannot execute server-side unless a serverless deployment target (e.g., Vercel/Netlify/Cloudflare) is configured or an explicit serverless endpoint is added in Units 03/08 with manual fallback preserved.
  - Note on `fetch-jobs.yml`: Committing feed updates via GitHub Actions works for static builds, **provided** the site redeploys after commit or serves feed JSON dynamically from `public/`. Currently `data/jobs.feed.json` is imported via static ES import (`import jobsFeed from '../data/jobs.feed.json'`), meaning the client only receives feed updates when a build/deploy runs after `fetch-jobs.yml` commits!

---

## 6. User Data & Backup Safety Procedure

- **Repository state:** Clean working tree; no real user JSON exports or private files exist on disk (`data/` holds seed/feed JSON only).
- **Browser `localStorage`:** Actual user records (if the user has already opened the app locally or on a deployed URL) live only in the browser under `placementOS.2027.v1` and any legacy keys (`placementOS.v2`, `placement_os_*`, `leetcode_*`, etc.).
- **Safe backup procedure before Unit 02+ schema changes:**
  1. Open the current app in your primary browser.
  2. Click **Export JSON** in the header (or go to **Settings → Export All 2027 Data (JSON)**) and save `placement-os-2027-YYYY-MM-DD.json` outside the repo.
  3. If **Settings** shows `Legacy LocalStorage Keys Detected (> 0)`, also click **1. Export Legacy JSON** and **2. Save Snapshot to legacy_backup**.
  4. Never clear browser storage until restore is verified.

---

## 7. Smallest Safe Implementation Sequence

Follow the 13-unit dependency chain (`UNIT_00` → `UNIT_12`) while keeping the Day 1 application workflow operational:
1. **Unit 01:** Extend `src/App.jsx` shell to align navigation with PRD §11.1 (`Today`, `Jobs`, `Applications`, `DSA`, `Learning`, `Projects`, `Connections` + `Settings`), shared page/state primitives, and explicit data-access boundary (`src/utils/storage.js`) while preserving current working `Jobs`, `Applications`, and `Today` routes.
2. **Unit 02:** Upgrade `src/utils/storage.js` to the canonical PRD §12 data model, stable IDs, source-vs-user field separation, migration safety (reject unknown future versions), diff-previewed restore + import report, and PRD §11.2 backup reminder (`>48h` OR `10+` mutations).
3. **Unit 03:** Expand `src/utils/eligibility.js` & `JobsView` for all 7 PRD eligibility labels, deterministic JD extraction, 20+ fixtures in `job_classifier_tests.json`, URL-fetch serverless helper (if hosting target supports it) with mandatory paste/manual fallback.
4. **Unit 04:** Upgrade `data/companies.seed.json` to PRD §5.12 schema (30–50 verified/honestly-labelled Bengaluru/Hyderabad candidates) and unify ATS adapters.
5. **Unit 05:** Serve feed as read-only runtime JSON (`public/data/jobs_feed.json` or equivalent), implement 5-tier deduplication + `JobSource` linking + non-destructive merge preserving `user_overrides`.
6. **Unit 06:** Implement deterministic 0–100 Top 10 Jobs Today scoring, explainability breakdown, and Gate 2 role-prep mapping.
7. **Unit 07:** Expand `ApplicationsView` with explicit submission confirmation modal on external apply links, full PRD §6.1 pipeline, assessments, interviews, and PPO/offer fields.
8. **Units 08–12:** Implement DSA canonical problems/attempts/pattern map/revisions/YouTube metadata (Unit 08), Projects/credentials audit (Unit 09), unified Today coach dashboard (Unit 10), Connections health & mobile/a11y polish (Unit 11), and E2E release verification (Unit 12).
