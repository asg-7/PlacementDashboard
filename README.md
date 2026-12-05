# Placement OS 2027

Offline-first, local-storage-backed placement execution dashboard and free local AI job intelligence system built for 2027 B.Tech graduates targeting Data Science, Data Analytics, Applied ML, Data Engineering, Software Engineering, and Backend roles.

---

## Architecture (Four Gates + Cross-Gate Coach + Local AI)

- **Gate 1 — Opportunity Intelligence (`Jobs`, `Connections`):**
  - **Multi-Source Job Provenance:** Every canonical job retains a `sources[]` array showing **Found on** provider badges, source class (`Employer ATS`, `3rd-party discovery`, `User-provided`), exact source listing URLs, and preferred official **Apply at** URLs across merged duplicates. One-click capture presets support LinkedIn, Naukri, Glassdoor, Internshala, Unstop, and Reddit.
  - **ATS Feeds & Modular Discovery (`src/integrations/sources/`):** Live-tested public Greenhouse, Lever, Ashby, and SmartRecruiters boards (`44`-company seed registry), daily scheduled static feed (`/data/jobs_feed.json`), Y Combinator / HN *Who is Hiring* public adapter, read-only public Reddit check, and a **Job-Alert Email / Portal Paste Importer** for restricted portals (LinkedIn, Naukri, Instahyre, Wellfound, Hirist.tech).
  - **Career-Ops Job Intelligence Engine (`src/domain/jobIntelligence.js`):** City & alias normalisation (`Bengaluru`/`Bangalore`, `Gurugram`/`Gurgaon`, NCR vs Noida distinction), numeric INR LPA / monthly / USD salary parsing (undisclosed pay is never treated as zero), role synonym matching, hard fresher/experience eligibility checks (`0–2` years, excluding senior/lead roles), explainable `0–100` match scoring (`Excellent`, `Good`, `Possible`, `Needs Manual Review`, `Low`, `Not Eligible`), and `Top 10 Jobs Today`.
  - **Free Local AI Bridge (`scripts/local-ai-bridge.mjs`):** Optional local companion bound strictly to `127.0.0.1:3001` connecting to **Ollama** (`qwen3.5:4b` at `127.0.0.1:11434`) for local CV-to-job evaluation and grounded CV/cover-letter/outreach drafts—with automatic deterministic JavaScript fallback when Ollama is stopped.
  - **Truthful Connection Centre (`Connections`):** Grouped capability cards for job discovery sources, coding platforms, SQL practice sources, and learning/GitHub providers with zero fake sync claims.

- **Gate 2 — DSA & SQL Mind Maps, Platform Sync, Submission Intelligence & Learning (`DSA`, `Learning`, `Preparation`):**
  - **DSA & SQL Visual Mind Maps (`DsaMindmapPanel.jsx`):** Default landing view in `DSA` with zoom/pan controls, expand/collapse, search, status/health filters, legend, and an accessible List View for narrow screens. Includes a dedicated 12-topic **SQL Interview Prep Mind Map** (`src/data/sqlPatterns.js`) with dialect query templates and isolated SQL health tracking.
  - **5 DSA/SQL Sub-tabs:** `Mind Map` (default), `Problems`, `Pattern Health` (editable weak thresholds), `Revision Queue` (editable spaced-repetition intervals), and `Platform Sync`.
  - **Platform Sync & Submission Intelligence (`src/domain/platformConnectors.js`, `ProblemDetailPanel.jsx`):** Official public Codeforces API connector (`user.info`, `user.status`, `user.rating`, `>2s` rate limit, identity confirmation, idempotent deduplication), NeetCode GitHub Sync partial connector (`asg-7/neetcode-submissions`), CSV/JSON export import with preview + manual capture for LeetCode/HackerRank/GFG/CodeChef/AtCoder, strict separation between platform acceptance and confirmed independent solves, null-safe percentile display (`Not supplied by this platform`), and evidence-based recommendations.
  - **Learning Tab (`LearningShellView.jsx`, 6 Sub-tabs):**
    1. **Playlists (To-do)** *(default)*: YouTube checklists keyed by `resourceId + videoId` (surviving refreshes, re-imports, and removed-video updates), exact-video links (`watch?v=<id>&list=<id>`), `Resume Next`, `Mark all up to here` + `Undo`, `Hide completed`, notes, sections, and manual fallback.
    2. **Roadmap**: `18` subjects (`16` core + `Web Development` + `AI/ML Engineering`), each with Learn & Practice hyperlinks from a single curated registry (`src/data/learningResources.js`) carrying honest verification states (`verified`, `seen_in_source`, `link_pending`, `broken`).
    3. **Practice Hub**: Ordered `NeetCode → LeetCode → HackerRank` with progress derived directly from canonical DSA/SQL records.
    4. **Library & Links**: Core 5 user-recommended resources plus full link-verification registry with batch HTTP check (`Re-check All Links`) and YouTube playlist candidate resolution (`api/fetch-job.js`).
    5. **Community (Reddit)**: `r/developersIndia`, `r/leetcode`, `r/learnprogramming`, `r/cscareerquestions`, and `r/programming` with prebuilt search links, Reddit-to-job capture, 2-thread candidate resource validation, and manual Instagram candidate capture.
    6. **Build**: Direct shortcut to `Projects`.

- **Gate 3 — Projects, Portfolio & Credentials (`Projects`):**
  - Public GitHub repository sync for `asg-7` (`19` repos) with ETag caching and rate-limit handling, provisional Tier 1–3 triage, editable decisions (`finish`, `polish`, `merge`, `archive`, `hold`, `done`, `unreviewed`), `"Not enough data"` honesty rule for unaudited repositories, strict 12-item Portfolio-Ready & confidentiality gate, resume-ready cap warning (`>5`), Learning subject tags, post-MVP shortlist gating (`LabLedger`/`SheetGuard`), and credential verification tracking.

- **Gate 4 — Placement Execution (`Applications`, `Outreach`) & Cross-Gate Coach (`Today`, `Settings`):**
  - Full application pipeline with explicit confirmation before marking external links `Applied`, linked assessments/interviews/offers, cross-gate Today coach, editable Job Search Profile & Verified Master CV (`private/cv/` gitignored), and versioned JSON backup/restore (`schemaVersion: "2027.4"`, safely migrating `2027.1`–`2027.3`) with 48h / 10-mutation reminders.

---

## Setup & Commands

```bash
npm install
npm run dev         # Start Vite dev server (http://localhost:5173)
npm run bridge      # Start local-only AI bridge (http://127.0.0.1:3001) for Ollama
npm run scan:local  # Run local job discovery scan -> private/local-scans/latest-scan.json
npm run lint        # Run ESLint across codebase
npm run test        # Run Vitest unit & integration suite (20 files, 125 passed | 1 skipped)
npm run build       # Build static production bundle into dist/
npm run test:e2e    # Run Playwright Chromium E2E suite (26 passed)
```

---

## Free Local AI & Windows Daily Automation (Zero Paid APIs)

1. **Install & start Ollama (one-time setup on Windows):**
   ```powershell
   & "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" serve
   & "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" pull qwen3.5:4b
   ```
2. **Start Placement OS + Local AI Bridge together:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\windows\start-placement-os.ps1
   ```
3. **Register a daily 9:00 AM Windows Task Scheduler scan (runs when PC is on):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\windows\register-daily-task.ps1 -Time "09:00"
   ```
4. **Stop local bridge:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\windows\stop-local-services.ps1
   ```

Private CV profiles (`private/cv/`), local scan reports (`private/local-scans/`), and generated application drafts (`generated-applications/`) are excluded from Git via `.gitignore` and are never sent to external AI providers.

---

## Environment Variables (Names Only)

- `YOUTUBE_API_KEY`: Optional server-side environment variable used exclusively by `api/fetch-job.js` (`mode=youtube_playlist`, `mode=resolve_youtube_playlist`) to fetch public YouTube Data API v3 metadata. **Never** place this key in `VITE_*` variables or frontend code.
- `LOCAL_BRIDGE_PORT` / `OLLAMA_HOST` / `OLLAMA_MODEL`: Optional local-only overrides for `scripts/local-ai-bridge.mjs` (defaults: `3001`, `http://127.0.0.1:11434`, `qwen3.5:4b`).
- `RUN_LIVE_ATS_SMOKE`: Optional test flag (`1`) enabling live network smoke checks against public ATS APIs in `tests/unit/companyRegistryAndAdapters.test.js`.

---

## Deployment & Scheduled Refresh

- **Frontend (Vercel / Static SPA):** Static Vite SPA built to `dist/`. When viewing the deployed HTTPS Vercel site, deterministic matching and public feeds work normally; local Ollama AI features require running locally (`npm run dev` + `npm run bridge`) on your Windows PC.
- **Serverless Helper (`api/fetch-job.js`):** Handles public job URL retrieval (blocking localhost/private IPs and login-gated domains), public YouTube playlist metadata & candidate resolution, and single/batch resource link checks.
- **Scheduled Feed (`.github/workflows/fetch-jobs.yml`):** Runs daily at `01:30 UTC` (`07:00 AM IST`) via `node scripts/fetch-jobs.mjs` and updates `public/data/jobs_feed.json`, `public/data/source_health.json`, and `public/data/failed_fetches.json`.

---

## Known Limitations

- **Browser-local persistence:** App state resides in browser `localStorage` (`placementOS.2027.v1`) and is not cloud-synced. Export JSON backups regularly via **Settings → Export JSON**.
- **Restricted portals:** LinkedIn, Naukri, Internshala, Unstop, Glassdoor, Instahyre, and Wellfound login-gated pages are intentionally not scraped; use **Import Alert Emails**, **Quick Capture**, or manual URL/JD paste.
- **Coding platform sync:** Codeforces uses its official public API; LeetCode, HackerRank, GFG, CodeChef, and AtCoder remain manual/user-export or GitHub-sync (`asg-7/neetcode-submissions`) only.
- **No private YouTube watch-history sync:** Playlist ticks are manual and persisted by `resourceId + videoId`.

---

## Rollback & Recovery

1. **User Data Recovery:** Use **Settings → Import / Restore JSON** with your latest exported `placement-os-2027-*.json` file. Diff preview preserves stronger user-owned records unless overwrite is explicitly confirmed.
2. **Code Rollback:** Revert to a prior known-good commit (`git revert` or redeploy a previous release in Vercel) and verify with `npm run lint && npm run test && npm run build && npm run test:e2e`.
