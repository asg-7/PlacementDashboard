# Placement OS 2027

Offline-first, local-storage-backed placement execution dashboard built for 2027 B.Tech graduates targeting Data Engineering, Data Analytics, Applied ML, Software Engineering, and Backend roles.

## Architecture (Four Gates + Cross-Gate Coach)

- **Gate 1 — Opportunity Intelligence (`Jobs`, `Connections`):** Company ATS seed registry (`44` companies, `8` live-tested public Greenhouse/Lever/Ashby/SmartRecruiters boards), scheduled read-only feed merge (`/data/jobs_feed.json`), three job intake paths (URL helper, pasted description, manual entry), 22-fixture eligibility & senior-exclusion classifier, Bengaluru/Hyderabad priority, and explainable 0–100 `Top 10 Jobs Today` scoring.
- **Gate 2 — Learning & Interview Preparation (`DSA`, `Learning`, `Preparation`):** Canonical DSA problems with append-only attempt history (`Independent`, `Hint used`, `Viewed solution`), 14-pattern health map with transparent weak thresholds, editable spaced-repetition intervals (`1, 3, 7, 14` days default), 16-subject beginner-first roadmap, and public YouTube playlist import with local per-video checkboxes (never reads private watch history).
- **Gate 3 — Projects, Portfolio & Credentials (`Projects`):** Repository audit inventory with strict 12-item Portfolio-Ready gate (including confidential/TSDPL data sanitization review), milestone/evidence tracking, isolated post-MVP shortlist (`LabLedger`/`SheetGuard` blocked without discovery validation), and honest credential eligibility tracking.
- **Gate 4 — Placement Execution (`Applications`, `Outreach`):** Full status pipeline (`To review` → `Saved` → `Ready to apply` → `Applied` → `Assessment` → `Technical interview` → `HR / final round` → `Offer` → `Accepted`/`Rejected`/`Withdrawn`/`Closed`/`No response`), explicit submission confirmation dialog before marking external URLs `Applied`, linked assessments/interviews, Internship/PPO evidence labels, and separate offer compensation breakdown.
- **Cross-Gate Placement Coach (`Today`) & Data Safety (`Settings`):** Real-record KPIs, cross-gate action queue updating source records, editable `5.5h` daily allocation with explicit minute logging, editable weekly targets (`15` quality apps, `5` outreach, `10` DSA, `1` portfolio item), and versioned JSON export/restore (`schemaVersion: "2027.3"`) with diff preview and 48h / 10-mutation backup reminders.

## Setup & Commands

```bash
npm install
npm run dev        # Start Vite dev server
npm run lint       # Run ESLint across active codebase
npm run test       # Run Vitest unit & component tests
npm run build      # Build static production bundle into dist/
npm run test:e2e   # Run Playwright Chromium end-to-end suite
```

## Environment Variables (Names Only)

- `YOUTUBE_API_KEY`: Optional server-side environment variable used exclusively by `api/fetch-job.js` (`mode=youtube_playlist`) to fetch public YouTube playlist metadata via YouTube Data API v3. **Never** place this key in `VITE_*` variables or frontend code. When unset, playlist tracking cleanly falls back to manual entry.
- `RUN_LIVE_ATS_SMOKE`: Optional test flag (`1`) enabling live network smoke checks against public Greenhouse/Lever/Ashby/SmartRecruiters APIs in `tests/unit/companyRegistryAndAdapters.test.js`.

## Deployment & Scheduled Refresh

- **Frontend:** Static Vite SPA built to `dist/` (deployable to Vercel or static hosting).
- **Serverless Helper:** Single Vercel function at `api/fetch-job.js` handling public job URL retrieval (blocking localhost/private IPs and login-gated domains), optional public YouTube Data API v3 playlist metadata, and public resource link checks.
- **Scheduled Feed:** `.github/workflows/fetch-jobs.yml` runs daily at `01:30 UTC` (`07:00 AM IST`) via `node scripts/fetch-jobs.mjs` and commits updated static feed files (`public/data/jobs_feed.json`, `public/data/source_health.json`, `public/data/failed_fetches.json`).

## Known Limitations

- **Browser-local persistence:** All user data resides in browser `localStorage` (`placementOS.2027.v1`) and is not cloud-synced. Always export JSON backups regularly before clearing browser data.
- **Static dev environment:** In local `vite dev` / `vite preview`, `/api/fetch-job` is not served unless running under Vercel serverless runtime; URL fetch and playlist imports automatically show manual paste/video fallback modes.
- **Manual-only platforms:** LinkedIn, Naukri, Internshala, Unstop, Glassdoor, Workday, and custom portals are intentionally unsupported for automated scraping or applying and require manual capture.
- **No private YouTube watch-history sync:** Playlist progress is tracked strictly via local per-video checkboxes.
- **Bundle chunk notice:** Production bundle JS is ~596 kB (`~162 kB` gzip) because bundled seed data is included directly for offline resilience.

## Rollback & Recovery

1. **User Data Recovery:** Use **Settings → Import / Restore JSON** with your latest exported `placement-os-2027-*.json` file. Diff preview preserves existing user-owned records unless overwrite is explicitly confirmed.
2. **Code Rollback:** Revert to a prior known-good commit (`git revert` or redeploy previous release tag in Vercel) and verify with `npm run lint && npm run test && npm run build && npm run test:e2e`.
