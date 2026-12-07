# PlacementDashboard Stability & Reliability Plan

**Repository:** `asg-7/PlacementDashboard`  
**Target branch:** `main`  
**Baseline commit:** `71d6889` (`CI` Run `#17` green)

This document establishes the operational defaults, failure-isolation guarantees, verification workflow, and recovery procedures for PlacementDashboard so that no single broken source, blocked runner IP, or flaky network call takes down job discovery, application tracking, or production builds.

---

## 1. Locked Operating Defaults

| Area | Locked Behaviour | Implementation Anchor |
| --- | --- | --- |
| **Verified ATS fetching** | Runs once daily at **7:00 AM IST** (`30 1 * * *` UTC) plus manual `workflow_dispatch` | `.github/workflows/fetch-jobs.yml` |
| **Reddit discovery** | **Manual / opt-in discovery initially** (`ENABLE_SCHEDULED_REDDIT` unset by default in CI to avoid 403/429 runner blocks) | `scripts/fetch-jobs.mjs`, `src/integrations/sources/reddit.js` |
| **X / Twitter & Instagram leads** | **Manual discovery only** (saved searches + explicit capture form; no background scraping) | `src/views/mvp/JobsView.jsx`, `src/integrations/sources/socialHiring.js` |
| **Individual source failure** | Isolated per source; never aborts healthy ATS boards or fails the entire feed | `scripts/fetch-jobs.mjs` (`runFetchJobs`) |
| **All sources fail** | Retains previous per-company jobs and preserves `lastSuccessfulRefresh` timestamp | `scripts/fetch-jobs.mjs`, `public/data/jobs_feed.json` |
| **Duplicate jobs & applications** | Canonical 5-tier deduplication links multi-source leads without duplicating active applications | `src/domain/jobDeduplication.js`, `src/domain/applicationPipeline.js` |
| **Blocked employer portals** | Keeps official career portal links visible even when automated feed scraping/filtering returns 0 roles | `src/views/mvp/JobsView.jsx`, `data/companies.seed.json` |
| **Dashboard offline / feed unavailable** | Local-first workspace (`placementOS.2027.v1`) remains fully usable offline for applications, prep, and outreach | `src/utils/storage.js`, `src/views/mvp/ApplicationsView.jsx` |
| **Fetch history & diagnostics** | Records source health, consecutive failures, HTTP block states (`runner_blocked` vs `error`), and dead-letter logs | `public/data/source_health.json`, `public/data/failed_fetches.json`, `src/utils/feeds.js` |
| **Recovery & retries** | Selective per-source retry via Connections matrix + 600ms inter-board pacing in scheduled fetcher | `scripts/fetch-jobs.mjs`, `src/domain/atsAdapters.js`, `src/views/mvp/ConnectionsView.jsx` |

> **Rule on fetch frequency:** Do not increase scheduled ATS frequency above once daily until repeated `Fetch Verified ATS Jobs` runs establish clean health across the verified company registry without rate limiting.

---

## 2. GitHub Actions Reliability

### 2.1 Continuous Integration (`.github/workflows/ci.yml`)
- Runs on `push` and `pull_request` targeting `main` and `placement-os-2027-overhaul`.
- Uses `actions/checkout@v5`, `actions/setup-node@v6` (`node-version: 24`, npm cache keyed on `package-lock.json`), and `npm ci`.
- Executes the full verification pipeline:
  1. `npm run lint` (`eslint .`)
  2. `npm run test` (`vitest run`)
  3. `npx playwright install --with-deps chromium` + `npm run test:e2e`
  4. `npm run build` (`vite build`)

### 2.2 Scheduled ATS Collector (`.github/workflows/fetch-jobs.yml`)
- Runs daily at `30 1 * * *` UTC (7:00 AM IST) and via manual `workflow_dispatch`.
- Runs `verifyRequiredDependencies()` at startup so missing `node_modules` fails fast with an explicit `npm ci` message.
- Distinguishes `runner_blocked` (HTTP 403/429 inside `GITHUB_ACTIONS`) from ordinary `error` statuses in `source_health.json` so CI egress limits are diagnosed separately from broken ATS slugs.
- Commits updated feed artifacts (`public/data/*.json` and `data/*.json` mirrors) only when `git diff --staged --quiet` detects changes.

---

## 3. ATS Fetch Failure Isolation & Last-Known-Good Preservation

In `scripts/fetch-jobs.mjs`:
1. Loads the existing `public/data/jobs_feed.json`, `public/data/source_health.json`, and `public/data/failed_fetches.json` before polling any source.
2. Iterates `verified_active` boards in `data/companies.seed.json` for supported ATS providers (`greenhouse`, `lever`, `ashby`, `smartrecruiters`) with a `600ms` delay between requests.
3. On any single source failure (`!res.ok`):
   - Restores `prevJobsByCompany.get(companyName)` into `nextJobs` so previously known roles are not wiped.
   - Updates `nextHealth` via `updateSourceHealthRecord(...)` and appends an entry to `failed_fetches.json` (capped at the latest 200 entries).
4. Updates `lastSuccessfulRefresh` only when `anyAtsSuccess === true`; if every ATS board fails, `lastSuccessfulRefresh` remains the previous good timestamp.
5. Deduplicates `nextJobs` with `deduplicateJobsCanonical` before writing the public feed and local mirrors.

---

## 4. Data Integrity & Duplicate Prevention

- **Feed Merge Non-Destructiveness (`src/domain/jobRefresh.js`):**
  - `mergeFeedSnapshotIntoState` merges incoming feed snapshots into existing state while retaining user-owned status, notes, custom fields, and `statusHistory`.
- **Canonical Deduplication (`src/domain/jobDeduplication.js`):**
  - Links multi-provider postings (`sources[]`) via requisition IDs, canonical URLs, and company/title matching without spawning duplicate cards or double-counted applications.
- **Single Active Application Guard (`src/domain/applicationPipeline.js`):**
  - Prevents duplicate active applications per requisition while supporting deliberate reapplication attempts (`attemptNumber`, `createReapplicationInDraft`).
- **Local Persistence & Recovery (`src/utils/storage.js`):**
  - Preserves `placementOS.2027.v1` across reloads, rejects unsupported future schema versions cleanly on import preview, and tracks mutation count / last backup age to prompt JSON backups.

---

## 5. Client-Side Error Handling & Offline Resilience

- **Route-level Error Boundaries (`src/App.jsx` / shell components):** Isolates view rendering faults so one failing route never whites out the entire dashboard.
- **Public URL Intake Fallbacks (`src/services/urlIntake.js`, `api/fetch-job.js`):** Detects login-gated or bot-protected URLs (e.g., LinkedIn, Naukri, Wellfound, Instahyre, Hirist, Instagram) and produces an editable fallback entry preserving the original URL rather than failing silently.
- **Blocked Portal Visibility (`src/views/mvp/JobsView.jsx`):** Keeps verified employer career portals accessible in the UI even when search/filter criteria yield zero matched jobs.

---

## 6. Vercel Deployment Reliability Checklist

*(Update this section once Vercel deployment screenshots / build logs / commit SHA are supplied.)*

- **Build command:** `npm run build` (`vite build`, output directory `dist/`).
- **Runtime parity:** Align Vercel Project Settings → Node.js Version with `.github/workflows/*.yml` (`24.x`).
- **Static feed assets:** Verify `/data/jobs_feed.json`, `/data/source_health.json`, and `/data/failed_fetches.json` serve with HTTP 200 from `public/data/`.
- **Serverless endpoint (`api/fetch-job.js`):** Verify same-origin URL intake responses handle upstream 403/429 cleanly with structured JSON fallback payloads (never unhandled 500s).

---

## 7. Automated Regression & Post-Sync Verification Runbook

Before merging or pushing changes to `main`:
1. `npm run lint` — verify zero ESLint warnings/errors.
2. `npm run test` — verify full Vitest suite (unit + UI + feed preflight & failure isolation).
3. `npm run test:e2e` — verify Playwright end-to-end flows, zero console/page errors, and mobile/desktop zero horizontal overflow.
4. `npm run build` — verify clean production bundle generation.

### Scheduled Fetcher Verification Procedure
After syncing `main`, manually dispatch **Fetch Verified ATS Jobs** (`fetch-jobs.yml`) in GitHub Actions and verify:
- Workflow exits `success` using `node-version: 24` and `npm ci`.
- `public/data/jobs_feed.json` and `public/data/source_health.json` remain valid JSON with accurate counts.
- `duplicatesLinked` deduplicates cross-board roles without dropping prior company jobs when any single board fails.
- Loading the live dashboard cleanly ingests `/data/jobs_feed.json` without overwriting local `applications` or `userPreferences`.
