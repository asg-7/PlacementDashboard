# Top 10 Jobs Today — Deterministic Scoring & Role-Prep Rubric

**Unit:** UNIT 06 — Top 10 Jobs Today, explainable scoring and role-specific preparation  
**PRD Alignment:** §5.1, §5.2, §5.4, §5.5, §5.7, §5.8, §7.1

---

## 1. Scoring Dimensions & Point Weights (Max 100)

| Dimension | Max | Rules | Missing / Uncertain Treatment |
|---|---:|---|---|
| **Eligibility** | 30 | `eligible` = 30; `likely_eligible` = 22; `internship_ppo_verified` = 18; `internship_ppo_unclear` = 10; `unclear` = 8 | `senior`, `not_eligible`, `likely_ineligible` score 0 and are **excluded** |
| **Role Alignment** | 20 | Priority (`Data/AI`, `Backend`, `Data Engineering`, `Data Analytics`, `Applied ML`) = 20; Adjacent IT (`Python`, `Java`, `Frontend`, `DevOps/Cloud`, `QA/Support`, `General SDE`) = 12 | `Unknown` / `Other` = **0** (never positive) |
| **Location Match** | 15 | Bengaluru = 15; Hyderabad = 13; Pune = 10; Remote — India = 10; Chennai = 9; Mumbai = 8; NCR = 7; Other India = 4 | Missing (`unknown`) or non-India = **0** |
| **Freshness** | 15 | `<= 24h` = 15; `<= 48h` = 13; `2–3d` = 10; `4–7d` = 7; `8–14d` = 4 | `> 14d` or missing timestamp = **0** |
| **Verified Skill Overlap** | 10 | `min(10, matches * 3)` (4+ matches = 10) against **explicitly confirmed** `settings.verifiedSkills` | Missing `verifiedSkills` or empty `job.skills` = **0** |
| **Compensation Signal** | 5 | Disclosed `>= minCompensationLpa` = 5; Disclosed numeric/stipend = 3; Disclosed `< target` = 2 | `undisclosed`, `unknown`, or `conflicting` = **0** |
| **Source Quality** | 5 | Verified public ATS (`api_fed`/`auto_verified`) = 5; Verified URL (`manually_confirmed`/`link_checked`) = 3 | `unverified` or unverified social leads = **0** (HTTP 200 on Reddit/social ≠ verified vacancy) |

---

## 2. Exclusions & Deterministic Tie-Breakers

- **Hard Exclusions:** `senior`, `not_eligible`, `likely_ineligible`, `Closed`, `Expired`, `merged_duplicate`, unverified/unreviewed/referral/discussion social leads (kept in the separate Social Leads queue until verified), and already-applied jobs (`Applied` / `OA` / `Interview` / `Offer` / `Accepted` / `Rejected` / `Withdrawn`).
- **Shortfall Rule:** If fewer than 10 jobs qualify, show only real qualifying records and display exact exclusion counts. Never pad with fake jobs.
- **Deterministic Tie-Break Order:**
  1. `totalScore` (descending)
  2. Freshness age in hours (ascending — newer first)
  3. `roleAlignmentPoints` (descending)
  4. `eligibilityPoints` (descending)
  5. `canonical_job_id` (ascending lexicographical)

---

## 3. Role Families & Gate 2 Prep Mapping (`src/domain/rolePrep.js`)

Supported PRD role families (`high` title confidence, `medium` JD skill confidence, or `unknown`): `Data/AI`, `Backend`, `Python`, `Java`, `Frontend`, `DevOps/Cloud`, `QA/Support`, `General SDE`, `Unknown`. Each role-prep item navigates to `#/dsa?topic=...` or `#/learning?topic=...` and flags missing external catalogue URLs honestly instead of rendering dead links.
