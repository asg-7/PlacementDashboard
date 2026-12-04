# Placement OS 2027 — Application Architecture & Conventions

**Unit:** UNIT 01 — Architecture, navigation shell and shared UI foundation  
**PRD Alignment:** §3.1, §4, §10, §11, §12  
**Stack:** React 18 + Vite 6 + Client-side `localStorage` (`placementOS.2027.v1`)

---

## 1. Module & Gate Boundaries

The application organizes features around the PRD's four gates and one cross-gate coach inside a unified shell (`src/App.jsx`):

| Gate / Layer | Primary Route(s) | Preserved Utility Route(s) | Owning Modules |
|---|---|---|---|
| **Cross-gate Placement Coach** | `today` (`#/today`) | — | `src/views/mvp/TodayView.jsx` |
| **Gate 1 — Opportunity Intelligence** | `jobs` (`#/jobs`), `connections` (`#/connections`) | `opportunities` (`#/opportunities`) | `src/views/mvp/JobsView.jsx`, `src/views/mvp/ConnectionsShellView.jsx`, `src/views/mvp/OpportunitiesView.jsx`, `src/utils/eligibility.js`, `src/utils/feeds.js` |
| **Gate 2 — Learning & Interview Prep** | `dsa` (`#/dsa`), `learning` (`#/learning`) | `preparation` (`#/preparation`) | `src/views/mvp/DsaShellView.jsx`, `src/views/mvp/LearningShellView.jsx`, `src/views/mvp/PreparationView.jsx` |
| **Gate 3 — Projects, Portfolio & Credentials** | `projects` (`#/projects`) | — | `src/views/mvp/ProjectsShellView.jsx` |
| **Gate 4 — Placement Execution** | `applications` (`#/applications`), `connections` (`#/connections`) | `outreach` (`#/outreach`) | `src/views/mvp/ApplicationsView.jsx`, `src/views/mvp/OutreachView.jsx`, `src/utils/quality.js`, `src/utils/csv.js` |
| **Shell, Routing & System** | — | `settings` (`#/settings`) | `src/App.jsx`, `src/shell/routes.js`, `src/services/dataAccess.js`, `src/components/shared/*`, `src/views/mvp/SettingsView.jsx` |

---

## 2. Routing & Navigation Contract (`src/shell/routes.js`)

- **Primary Navigation (PRD §11.1):** `Today`, `Jobs`, `Applications`, `DSA`, `Learning`, `Projects`, `Connections` (`PRIMARY_ROUTES`).
- **Secondary Workspace Utilities:** `Outreach`, `Preparation`, `Opportunities`, `Settings` (`SECONDARY_ROUTES`) preserve existing working MVP workflows while keeping primary navigation aligned with the PRD.
- **URL Synchronization:** Active routes sync with `window.location.hash` (`#/today`, `#/jobs`, etc.).
  - Refreshing the browser on any route preserves the active view.
  - Browser Back/Forward (`hashchange` / `popstate`) navigates cleanly between visited routes.
  - Unknown hashes resolve safely to `today` with a dismissible `StateBanner` notice (`unknown-route-banner`).
- **Route Guarding:** No authentication exists or is required in this local-first application; route validation is handled purely via `parseRouteFromHash` whitelist matching.
- **Accessibility & Keyboard Support:**
  - Semantic `<header>`, `<nav aria-label="Primary Navigation">`, `<nav aria-label="Secondary Navigation">`, `<main id="main-content">`, and a `Skip to main content` link.
  - Active routes carry `aria-current="page"`.
  - Nav strips support `ArrowLeft`, `ArrowRight`, `Home`, and `End` focus movement alongside standard `Tab` / `Enter` / `Space`.

---

## 3. Shared Data-Access Boundary (`src/services/dataAccess.js`)

- **Single Persistence Rule:** Feature views and components must **never** read or write `window.localStorage` directly with ad-hoc keys. All state reads, saves, immutable mutations (`applyStateMutation`), feed merges (`mergeFeedIntoState`), job re-evaluations (`reevaluateJobsInState`), and JSON export snapshots (`createExportSnapshot`) go through `src/services/dataAccess.js` (backed by `src/utils/storage.js`).
- **Mutation Flow:**
  1. Views receive `state` and `mutateState(draft => ...)` (or `setState` in `SettingsView` for restore) from `App.jsx`.
  2. `App.jsx` persists state updates via `saveAppState(state)`.
  3. Storage failures (such as `QuotaExceededError`) surface as a persistent `StateBanner` (`storage-error-banner`) with an immediate `Export Backup` action.

---

## 4. Error Propagation & Shared UI State Patterns

- **Error Isolation (`src/components/shared/RouteErrorBoundary.jsx`):**
  - `<RouteErrorBoundary key={...}>` wraps the active route inside `<main>`.
  - A runtime error inside one route renders `ErrorState` with **Retry Route** and **Return to Today** buttons; the shell header, navigation bars, persisted state, and all other routes remain intact.
  - Errors are normalized via `normalizeUserError(err)` so user-facing messages never leak raw stack traces or sensitive values.
- **Shared State Components (`src/components/shared/StatePatterns.jsx`):**
  - `PageHeader` — uniform Gate eyebrow, `<h1>` title, subtitle, and actions row.
  - `StateBanner` — `info | warn | success | error` inline alerts with accessible `role="status"` / `role="alert"`.
  - `LoadingState` — accessible loading spinner (`role="status"`, `aria-live="polite"`).
  - `EmptyState` — honest empty state with recovery CTA.
  - `ErrorState` — structured error state with retry and fallback navigation.
  - `ConfirmDialog` — modal confirmation dialog (`role="dialog"`, `aria-modal="true"`, Escape-to-cancel, `disabled` support) for destructive or irreversible actions.
  - `ModulePlaceholderCard` — honest shell placeholder for unimplemented gates (`Unit 08`, `Unit 09`), explicitly banning fake metrics.

---

## 5. How Future Units (02–12) Must Add Features

1. **Data & Schema (Unit 02+):** Add canonical entity types, validation, and migrations in `src/utils/storage.js` (or domain modules imported by `src/services/dataAccess.js`) and expose operations through `src/services/dataAccess.js`. Never add competing `localStorage` keys.
2. **Replacing a Placeholder Route (Units 04, 08, 09, 11):** Replace `<DsaShellView />`, `<LearningShellView />`, `<ProjectsShellView />`, or `<ConnectionsShellView />` in `src/App.jsx` with the full view while keeping the same route ID in `src/shell/routes.js`.
3. **UI States:** Reuse `PageHeader`, `StateBanner`, `LoadingState`, `EmptyState`, `ErrorState`, and `ConfirmDialog` from `src/components/shared/StatePatterns.jsx` instead of inventing duplicate banner/modal markup.
4. **External I/O & Failures:** Always normalize errors with `normalizeUserError` and provide a manual fallback whenever a remote fetch/API fails.
5. **Testing:** Every new unit must keep existing Vitest (`npm run test`), Playwright (`npm run test:e2e`), ESLint (`npm run lint`), and Vite build (`npm run build`) checks green.
