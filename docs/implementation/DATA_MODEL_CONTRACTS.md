# Canonical Data Model, Ownership & Merge Contracts

**Unit:** UNIT 02 — Canonical data model, persistence, migrations and backup/restore  
**Schema Version:** `2027.3` (supported migrations from `2027.1`, `2027.2`)  
**Storage Key:** `placementOS.2027.v1` (browser `localStorage`)

---

## 1. Canonical Entities (`src/domain/canonicalModel.js`)

All 17 PRD §12 entities are defined with deterministic/stable ID builders and validators (`src/domain/validation.js`):

1. `Job` (`canonical_job_id`, `id`, `sources[]`, `sourceSnapshot`, `userOverrides`)
2. `JobSource` (`id`, `canonical_job_id`, `sourceType`, `atsProvider`, `boardSlug`, `externalJobId`, `requisitionId`, `sourceUrl`, timestamps, `sourceStatus`)
3. `Company` (`id`, `company_name`, `cities`, `careers_url`, `ats_provider`, `ats_board_slug`, `ats_board_url`, `test_status`, `last_tested_at`)
4. `Application` (`id`, `canonicalApplicationId`, `jobId`, `status`, `statusHistory[]`, `confirmationStatus`, `assessmentIds[]`, `interviewIds[]`, `offerId`, `internshipPpoStatus`)
5. `Assessment` (`id`, `applicationId`, `canonicalJobId`, `type`, `dueDate`, `status`, `platform`, `link`, `result`, `topics[]`)
6. `Interview` (`id`, `applicationId`, `canonicalJobId`, `round`, `scheduledAt`, `topics[]`, `questions[]`, `selfAssessment`, `feedback`, `outcome`)
7. `Offer` (`id`, `applicationId`, `canonicalJobId`, `ctc`, `fixedPay`, `variablePay`, `joiningBonus`, `equity`, `location`, `workMode`, `bondAgreement`, `probation`)
8. `LearningItem` (`id`, `topic`, `category`, `level`, `status`, `plannedMinutes`, `actualMinutes`, `resourceUrl`)
9. `Playlist` (`id`, `url`, `title`, `channel`, `videoCount`, `lastSyncedAt`, `syncStatus`)
10. `PlaylistVideo` (`id`, `playlistId`, `videoId`, `title`, `position`, `status`, `completed`, `watchedDate`, `notes`, `unavailable`)
11. `DSAProblem` (`id`, `canonicalProblemId`, `platform`, `platformId`, `title`, `primaryPattern`, `secondaryPatterns[]`, `masteryState`, `attemptCount`, `independentSolved`, `nextRevisionDate`)
12. `DSAAttempt` (`id`, `problemId`, `canonicalProblemId`, `solveType` = `independent | hint_used | viewed_solution`, `independent`, `attemptedAt`)
13. `Project` (`id`, `name`, `repoUrl`, `demoUrl`, `status`, `priorityGroup`, `privacyReviewed`, `hasConfidentialDataWarning`, `checklist`)
14. `ProjectMilestone` (`id`, `projectId`, `title`, `status`, `dueDate`, `completedAt`, `evidenceUrl`)
15. `Credential` (`id`, `provider`, `name`, `costModel`, `examCostNote`, `eligibilityStatus`, `verificationStatus`)
16. `RefreshRun` (`id`, `startedAt`, `completedAt`, `trigger`, `overallStatus`, `counts`, `sourceResults[]`)
17. `UserPreferences` (`weeklyTargets`, `dailyTimeAllocationHours`, `revisionIntervalsDays`, `freshnessWindowHours`, `lastBackupAt`, `backupReminderHours: 48`, `backupReminderMutationThreshold: 10`)

---

## 2. Data Ownership & Non-Destructive Merge Rules

### Jobs (`mergeJobSourceUpdate`)
- **Source-owned fields** (updated on feed refresh): `company`, `title`, `officialApplicationUrl`, `location`, `workMode`, `employmentType`, `jobDescriptionCompressed`, `postingDate`, `lastSeen`, `lastChecked`, `lastConfirmedActive`, `closedAt`, `activeStatus`, `sources[]`, `sourceSnapshot`.
- **User-owned fields** (never overwritten by feed refresh): `applicationStatus`, `saved`, `notes`, `userTags`, `verificationLevel`, `benchmarkNote`, `humanConfirmations`, `userOverrides`.
- **Status invariant:** `applicationStatus` only moves monotonically forward by `APPLICATION_STATUS_RANK` during merges (`Applied` / `Offer` / `Rejected` never revert to `Discovered`).

### DSA Problems & Attempts (`appendDsaProblemAttempt`)
- `DSAAttempt` records are append-only; re-solving appends a new attempt without erasing prior attempts.
- `DSAProblem.masteryState` and `independentSolved` follow `DSA_MASTERY_RANK` and never downgrade on refresh or safe import.

### Playlists & Videos (`mergePlaylistMetadata`)
- Metadata refresh updates playlist title/count and video titles/positions, appends new videos as `not_started`, and marks removed videos `unavailable: true` without deleting them.
- Per-video `completed`, `status`, `watchedDate`, and `notes` are user-owned and never downgraded by metadata sync.

### Projects & Applications
- `Application`, `Assessment`, `Interview`, `Offer`, `Project`, and `ProjectMilestone` records are user-owned; closing a job in the feed never deletes linked applications.
- Referential delete guards in `deleteCanonicalEntity` (`src/services/dataAccess.js`) block silent deletion of jobs with active applications, applications with assessments/interviews/offers, or DSA problems with attempt history.

---

## 3. Schema Migration & Backup/Restore Contract

- **Migrations (`src/domain/migrations.js`):** `2027.1` and `2027.2` automatically migrate to `2027.3` on load or import. Unknown future versions (e.g., `2027.4+`, `2028.0`) are rejected with `UNSUPPORTED_SCHEMA_VERSION` and never silently imported or overwritten in browser storage.
- **Backup Reminder (`src/utils/storage.js`):** `shouldShowExportReminder` triggers when `lastExportAt` is missing, `> 48 hours` have elapsed since `lastExportAt`, or `mutationsSinceLastExport >= 10`.
- **Restore Flow (`src/domain/backupRestore.js` + `SettingsView.jsx`):**
  1. Parse & validate JSON and schema version (`parseBackupPayload`).
  2. Validate entity schemas, URLs, dates, duplicate IDs, and foreign-key references (`previewBackupRestore`).
  3. Preview additions, updates, conflicts, and invalid/skipped records.
  4. Default **Restore Safely** preserves stronger user-owned states; **Overwrite Conflicting User Fields** requires explicit `ConfirmDialog` confirmation.
  5. Outputs a structured Import Report (`added`, `updated`, `preservedConflicts`, `overwrittenConflicts`, `skippedInvalid`).
