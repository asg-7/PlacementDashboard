# Job Finder & Job Discovery Upgrade — Implementation Changes

**Repository:** `asg-7/PlacementDashboard`  
**Target branch:** `main`  
**Scope:** Jobs Finder, filters, source discovery, social hiring leads, and job-linked outreach  
**Primary constraint:** Extend the existing job-fetching and canonical-job pipeline. Do not replace it, introduce a second job database, or rebuild the feed refresh mechanism.

---

## 0. Implementation mandate — read before changing code

This repository already has a working job discovery system. The implementation must preserve it.

### Existing working architecture to retain

1. `data/companies.seed.json` is the company/ATS registry.
2. `src/domain/atsAdapters.js` fetches public Greenhouse, Lever, Ashby and SmartRecruiters boards.
3. `scripts/fetch-jobs.mjs` runs the scheduled ATS collection and writes the existing feed artifacts.
4. `.github/workflows/fetch-jobs.yml` schedules/manual-triggers the existing fetch workflow.
5. `public/data/jobs_feed.json`, `public/data/source_health.json` and `public/data/failed_fetches.json` are the deployed public feed artifacts.
6. `src/domain/canonicalModel.js` defines canonical Job and JobSource records.
7. `src/domain/jobDeduplication.js` implements the existing five-tier duplicate matching.
8. `src/domain/jobRefresh.js` merges feed snapshots non-destructively and retains user-owned application state.
9. `src/views/mvp/JobsView.jsx` is the actual Jobs UI.
10. `src/domain/jobScoring.js` and `src/components/shared/Top10JobsPanel.jsx` already implement the deterministic Top 10 Today experience.
11. `src/integrations/sources/emailAlerts.js` already imports pasted alerts from LinkedIn, Naukri, Instahyre, Wellfound and Hirist.
12. `src/services/urlIntake.js` and `api/fetch-job.js` already support safe public-URL capture with explicit login/bot-gated fallbacks.
13. `src/views/mvp/OutreachView.jsx` already stores contacts and tracks outreach stages.

**Do not replace any of these systems.** Extend the existing interfaces and data contracts in place. Reuse `mutateState`, `mergeFeedSnapshotIntoState`, `createJob`, `createJobSource`, `findDuplicateMatch`, existing source health reporting and existing tests.

### Explicit non-goals

- No new backend, database, queue, cron service, or scraping framework.
- No rewrite of the existing ATS adapters or company registry.
- No replacement of `jobs_feed.json` or the current refresh workflow.
- No new localStorage key. Keep `placementOS.2027.v1`.
- No destructive schema migration merely to add optional source metadata.
- No scraping of LinkedIn, Naukri, Wellfound, Instahyre, Hirist or Instagram behind login/bot protections.
- No automatic LinkedIn connection requests, DMs, Reddit messages, X DMs, or Instagram DMs.
- No fabricated jobs, salary values, employer identities, recruiter identities, mutual connections or verification statuses.
- No personality inference based on someone's appearance or speculative personality archetypes. Outreach personalisation must use observable professional context supplied by the user or publicly visible profile/post details.

Before editing, inspect the current versions of every file listed below. Do not assume this document replaces code-level review.

---

## 1. Current repository findings and gaps

### 1.1 Existing strengths — preserve them

- Four public ATS providers are already supported.
- Wellfound, Hirist and Instahyre already exist in `SOURCE_CAPABILITY_MANIFEST` as `alert_or_manual_only`, with appropriate terms/scraping caveats.
- Reddit public JSON discovery already exists in `src/integrations/sources/reddit.js`.
- Reddit is currently a single-subreddit fetcher (default `developersIndia`).
- `discoverAllPermittedSources()` can include Reddit, but it defaults to `includeReddit = false`.
- The Jobs page's `handleScanForJobs` currently calls the local bridge and fallback discovery with `includeReddit: false`.
- `JobsView.jsx` already has alert-email import, manual URL/JD/manual capture, source badges, verification, eligibility, match scoring, a detail drawer and Top 10.
- The current filter state includes employment type, role lane, eligibility, verification, salary confidence, AI match category, city and free-text search.
- The current free-text search only searches company, title, location and notes; it does not search the job description, skills, source author or subreddit.
- There is no source-provider filter, work-mode filter, explicit experience filter, posting-age filter, active-status filter or submitted-application filter in the visible Jobs filter controls.
- Salary filtering currently filters the salary confidence/status label; it is not a numeric minimum-CTC filter.
- Existing Top 10 scoring is already 100 points: eligibility 30, role alignment 20, location 15, freshness 15, verified skill overlap 10, compensation 5, source quality 5. Do not replace this with a different weighting system in this change.
- The current `OutreachView` already tracks contact types and stages, but it is not yet connected to an individual job. It has a basic message template and manual contact entry.
- The current LinkedIn shortcut subtab is a useful interaction pattern; generalise it into social hiring shortcuts rather than replacing it.

### 1.2 Important distinction

A formal vacancy and a social hiring post are not always the same thing.

A social post can be:
- A confirmed job announcement.
- An unverified hiring lead.
- A referral offer.
- A recruiter asking candidates to DM.
- A founder expressing interest in hiring without a specific requisition.
- A discussion about hiring, not an actual vacancy.

Do not turn every matching social post into a verified job. Preserve the original post, label it as a lead, and require review before treating it as an employer-confirmed opening.

---

## 2. Source coverage changes

### 2.1 Extend the existing source capability manifest

**File:** `src/integrations/sources/discoverAllSources.js`

Keep all current entries and their current capability modes. Add these entries:

| ID | Display name | Capability mode | Default behaviour |
|---|---|---|---|
| `startuparena` | StartupArena.gg | `alert_or_manual_only` unless a supported public endpoint is verified | URL/manual capture |
| `dailyfreshjobs` | DailyFreshJobs (Instagram) | `manual_or_url_capture` | Manual post URL/caption capture |
| `x_twitter` | X / Twitter Hiring Search | `saved_search_manual` | Saved search shortcuts + manual post capture |
| `reddit` | Reddit Hiring Communities | Existing public read-only mode | Public JSON where available; manual fallback |

Keep Wellfound, Instahyre and Hirist in their current alert/manual modes. Do not promote them to automatic scraping merely because they are added to the UI.

For every manifest entry, expose a clear note explaining what the app actually does. A saved-search shortcut is not an automated integration. A manual capture source must not report itself as successfully scanned.

### 2.2 Provider identity and labels

**Files:**
- `src/domain/canonicalModel.js`
- `src/views/mvp/JobsView.jsx`
- `src/integrations/sources/emailAlerts.js` (only if provider auto-detection needs extension)

Add stable provider IDs:
- `wellfound`
- `instahyre`
- `startuparena`
- `hirist`
- `dailyfreshjobs`
- `x_twitter`
- `reddit`

Add domain inference in `inferJobProvider()` for known public URLs:
- `wellfound.com` / `angel.co` → `wellfound`
- `instahyre.com` → `instahyre`
- `startuparena.gg` → `startuparena`
- `hirist.tech` / `hirist.com` → `hirist`
- `reddit.com` → `reddit`
- `x.com` / `twitter.com` → `x_twitter`
- Instagram post/reel URLs → `dailyfreshjobs` only when the user explicitly selects that source; do not assume every Instagram URL is DailyFreshJobs.

Add display labels in `PROVIDER_LABELS` and source quick-capture presets. Keep provider IDs lowercase and stable.

### 2.3 Wellfound, Instahyre, Hirist and StartupArena

**Files:**
- `src/integrations/sources/discoverAllSources.js`
- `src/integrations/sources/emailAlerts.js`
- `src/views/mvp/JobsView.jsx`

Retain the current supported method:
1. User opens the platform's saved search/profile.
2. User pastes a job-alert email or public listing URL.
3. Existing alert parser / URL intake is used.
4. Parsed fields are shown for review.
5. User saves the job into the existing canonical jobs collection.
6. Existing deduplication links a second source to an existing canonical job.

Add StartupArena to the alert parser's provider detection only if its real alert text can be reliably identified. Do not invent a StartupArena email format. If not reliably detectable, let the user select it explicitly in the provider selector.

Add a StartupArena quick-capture preset and source selector. Keep its capability marked manual until a documented, permitted, stable public feed/API is actually implemented and tested.

### 2.4 DailyFreshJobs / Instagram

**Files:**
- `src/views/mvp/JobsView.jsx`
- `src/domain/canonicalModel.js` only if optional source metadata is needed
- `src/domain/jobDeduplication.js` only if tests expose a real duplicate-key issue

Add a DailyFreshJobs quick-capture preset. The existing capture form must accept:
- Original Instagram post/reel URL.
- Caption or transcript pasted by the user.
- Employer/company (unknown must remain explicitly unknown, not guessed).
- Job title (if stated).
- Location/work mode (unknown if absent).
- Experience/batch wording (unknown if absent).
- Salary (undisclosed if absent).
- Source author/account label.
- Date posted (only if known).
- Application URL (if supplied separately).

Instagram post/reel is the source URL, not automatically the employer application URL. Keep `sourceUrl` and `officialApplicationUrl` distinct.

Do not scrape Instagram or claim that DailyFreshJobs is automatically monitored. The first implementation is user-assisted capture, which is reliable and consistent with the current app.

---

## 3. Reddit multi-community discovery

**Files:**
- `src/integrations/sources/reddit.js`
- `src/integrations/sources/discoverAllSources.js`
- `src/views/mvp/JobsView.jsx`
- `scripts/fetch-jobs.mjs` (only for scheduled Reddit collection, see §4)
- Relevant tests under `tests/unit` and `tests/e2e`

### 3.1 Communities to support

The reel names:
- `r/remotejobs`
- `r/forhire`
- `r/digitalnomad`
- `r/cscareerquestions`
- A remote-work community (resolve the exact subreddit name and verify it exists before adding it)

For this India-focused placement workflow, also support:
- `r/developersIndia`
- `r/FresherTechJobsIndia`
- `r/IndiaJobs`
- `r/InternshipsIndia`
- `r/bangalorejob`

Do not assume every subreddit exists, permits job posts, or has an active hiring feed. Validate availability and subreddit rules. Keep a configurable list so inactive/renamed communities can be disabled without code rewrites.

### 3.2 Refactor the existing fetcher without replacing it

Keep `fetchRedditJobs({ subreddit, fetchImpl, nowIso, settings, timeoutMs })` backward compatible.

Add a wrapper, e.g. `fetchRedditCommunities({ subreddits, ...options })`, that:
- Calls the existing single-subreddit fetcher for each enabled subreddit.
- Uses bounded concurrency (maximum 3 concurrent community requests).
- Preserves a separate source report for each subreddit.
- Aggregates the real jobs and counts.
- Uses the existing canonical `createJob()` / `createJobSource()` builders.
- Does not use cookies, login sessions, CAPTCHA bypass or scraping proxies.
- Treats HTTP 403/429 as blocked/rate-limited, not as an empty successful feed.
- Retains previously imported records when a subreddit fails.
- Does not let one community's failure prevent other community results from being returned.

Keep request limits modest (current single fetch limit is 15). Do not aggressively poll every subreddit.

### 3.3 Search relevance and social-lead classification

The existing Reddit implementation creates a placeholder company value `Reddit Lead (Confirm Company)` and currently uses the post title as the job title. Improve this carefully.

For Reddit posts:
- Preserve the original post title, selftext, permalink, subreddit, author username (if publicly returned), post timestamp and outbound URLs.
- Attempt conservative extraction of company and role only when the text explicitly contains them.
- If company cannot be reliably extracted, use a neutral explicit value such as `Company not identified — verify lead`, and set a field indicating that employer identity is unconfirmed.
- Do not use a generic company string to merge unrelated posts.
- Store source post ID as `externalJobId` and permalink as source URL.
- Add an explicit social-lead classification such as `leadKind: 'job_post' | 'referral' | 'hiring_signal' | 'discussion' | 'unknown'`.
- Only promote `job_post` and credible `hiring_signal` records into the normal recommended jobs list after the existing eligibility/verification process.
- Referral posts should remain visible as referral leads and link to the existing Outreach workflow.
- Discussions should not appear as vacancies.

Use a conservative keyword classifier; no AI claim of verification. If classification confidence is low, label `Needs review`.

### 3.4 Reddit UI behaviour

Add Reddit communities to the Social Hiring section (see §5). Each community row should show:
- Subreddit name.
- Enabled/disabled state.
- Last checked timestamp.
- Last status (healthy / rate-limited / unavailable / manual-only).
- Number of posts retrieved.
- Open subreddit search link.
- Capture a post URL action.

Do not state a community is monitored if it is only a shortcut. Clearly distinguish `Public JSON checked` from `Search shortcut only`.

---

## 4. Integrate Reddit into the existing refresh pipeline

**Files:**
- `src/integrations/sources/discoverAllSources.js`
- `scripts/fetch-jobs.mjs`
- `.github/workflows/fetch-jobs.yml` only if needed
- Existing feed and refresh tests

### 4.1 Local scan

In `JobsView.jsx` `handleScanForJobs()`, stop hardcoding `includeReddit: false` for both local bridge and fallback discovery.

Use a persisted source preference (or a sensible default) to decide whether Reddit public JSON discovery is enabled. Default can be enabled for the India-focused communities with conservative request limits, but provide a disable switch. Keep YC/HN and ATS discovery exactly as they currently work.

The scan report must include Reddit per-subreddit status and distinguish:
- Retrieved social posts.
- Posts classified as job leads.
- Posts needing review.
- Failed / blocked communities.

### 4.2 Scheduled feed

The existing `scripts/fetch-jobs.mjs` currently fetches verified ATS company boards and writes both `data/*.json` and `public/data/*` feed artifacts. Extend this script to call the existing Reddit source wrapper after/beside the ATS loop.

Important:
- Do not change the existing ATS loop, company registry contract, ATS adapter URLs, ATS filtering or deduplication flow.
- Do not make Reddit a company ATS provider.
- Add Reddit jobs to the same `nextJobs` array before the existing `deduplicateJobsCanonical(nextJobs)` call.
- Append per-subreddit source-health rows to `nextHealth` using the existing health shape, or extend it additively with a source category field.
- On Reddit failure, keep previous Reddit records from the previous feed; do not mark every old Reddit record closed just because a source was blocked.
- Ensure the scheduled feed's `lastSuccessfulRefresh` semantics do not imply every source succeeded when only ATS succeeded. Keep per-source statuses authoritative.
- Preserve the current output file names and mirror behaviour.

If this scheduled integration creates a false impression that a source is reliable despite frequent 403/429 responses, disable scheduled Reddit requests and keep the UI shortcut/manual URL capture. Honesty is more important than a green status.

### 4.3 X/Twitter is not an unauthenticated feed

Do not add an invented X scraping endpoint to the existing scheduled fetch script.

First release:
- Saved X search shortcuts with query URLs.
- Open search in X sorted by Latest.
- User copies/pastes the post URL and text into existing capture form.
- The post is marked `unverified` until checked.

An authorised X API integration may be considered later only if the developer has valid credentials, confirmed API access and documented quota/cost. If implemented, credentials must be server-side and source health must show quota/errors. Never expose an API token in the React bundle.

---

## 5. Jobs page UI: preserve layout, add a Social Hiring subtab

**Primary file:** `src/views/mvp/JobsView.jsx`

Do not redesign the Jobs page. Keep its current card style, top-level actions, Top 10 panel, filter row, detail drawer, manual capture form and Source Health table.

### 5.1 Extend the existing tab strip

Current subtabs:
- Jobs
- Top 10 Today
- Source Health
- LinkedIn Shortcuts
- Company Seed

Rename/generalise `LinkedIn Shortcuts` to **Social Hiring**. Retain all existing LinkedIn shortcut records and functionality; do not delete or rename their persisted data.

The Social Hiring subtab should contain three compact sections:

1. **X / Twitter saved searches**
2. **Reddit communities**
3. **Instagram / other social leads**

Do not create a second full job feed. Social results that are accepted as job leads enter the existing canonical Jobs list; referral-only posts can be linked to Outreach.

### 5.2 X saved-search library

Provide editable saved searches and an Open button. Default queries should be relevant to India, Bangalore and entry-level technology roles, while retaining a remote query.

Initial search ideas (validate X search syntax and encode query parameters correctly):
- `hiring ("Python developer" OR "backend developer") ("India" OR "Bangalore" OR "Bengaluru")`
- `hiring (fresher OR "new grad" OR "0-1 years") India`
- `"we are hiring" (developer OR engineer) ("DM me" OR "DMs open")`
- `referral (SDE OR "software engineer" OR "data analyst") India`
- `hiring (remote OR "work from anywhere") (Python OR "software engineer")`
- `"looking for interns" (tech OR developer OR data) India`

Use X search URLs with a Latest filter (e.g. `https://x.com/search?q=<encoded-query>&f=live`). Verify links in a browser before shipping.

Each saved search row:
- Search label.
- Query text (editable).
- Open Latest button.
- Copy query button.
- Last opened timestamp if easily available; do not pretend to know when X results were refreshed.
- `Capture a post` action opening the existing capture form with provider `x_twitter`.

Do not auto-DM. Add a small usage note: review the post, verify the author/company, then contact manually and respectfully.

### 5.3 Reddit communities UI

Show the enabled subreddit list, source status and search links. Add:
- Toggle enabled/disabled.
- Open Latest/Search.
- Copy subreddit URL.
- Capture Reddit post URL.

Store the selected communities in existing persisted app state/preferences through `mutateState`; do not use ad-hoc localStorage keys.

### 5.4 Instagram / social capture

Show DailyFreshJobs as a manual source. Add a capture action that preselects provider `dailyfreshjobs`. No auto-monitoring claim.

### 5.5 Quick-capture row and manual form

Extend the current quick-capture presets with:
- Wellfound
- Instahyre
- StartupArena
- Hirist
- Reddit
- X / Twitter
- DailyFreshJobs / Instagram

Keep existing LinkedIn, Naukri, Glassdoor, Internshala and Unstop presets.

Extend the `Found On (Source Provider)` select with the same providers. Add a source-author/account field and optional original-post timestamp if it can be added without breaking the existing draft object. Keep all fields optional except company and title for normal job records. For an unidentified social lead, allow a dedicated review/lead path rather than forcing fabricated company/title values.

Make clear that:
- Source URL = original post/listing where the lead was found.
- Official Application URL = employer application destination.
- These URLs may be different.
- A social post with no employer application URL is still a lead, not an application-ready verified job.

---

## 6. Improve the existing filters — do not replace them

**File:** `src/views/mvp/JobsView.jsx`

Keep the current quick filter row and `More Filters` disclosure. Extend the existing state and `filteredJobs` predicate.

### 6.1 Keep current filters

Do not remove:
- Employment type tabs.
- Free-text search.
- AI match tier.
- City.
- Role lane.
- Eligibility.
- Verification.
- Salary confidence.

### 6.2 Add filters

Add these filters to the existing More Filters row or a second compact row:

| Filter | Values / behaviour |
|---|---|
| Source | All, ATS/company careers, LinkedIn, Naukri, Wellfound, Instahyre, StartupArena, Hirist, Reddit, X, Instagram/DailyFreshJobs, manual |
| Work mode | All, Remote, Hybrid, On-site, Unknown |
| Experience | All, Fresher/0 years, 0–1, 0–2, 1–2, 3+ years, Unknown |
| Posting age | All, 24h, 3 days, 7 days, 14 days, 30 days |
| Active state | All active, New, Updated, Closing soon, Unverified, Closed/Expired history |
| Application state | All, Not applied, Saved, Applied, Rejected/Withdrawn |
| Salary minimum | Numeric LPA threshold based on parsed/disclosed salary fields |
| Include undisclosed salary | Separate checkbox/toggle; enabled by default |

### 6.3 Salary filter semantics

The user's target is around ₹7–8 LPA, but do not make ₹7 LPA a hard exclusion.

- Add a numeric `minimumSalaryLpa` filter, default unset (or default to 7 only if the UI makes clear it is a preference rather than a global exclusion).
- Include a separate `Include undisclosed salary` toggle, default ON.
- Only compare numeric salary values that are actually present and normalised.
- Do not infer salary from company, role, Glassdoor averages or third-party estimates.
- If the record only has an unparseable salary string, treat it as unknown.
- A disclosed range overlaps the filter if its maximum is at/above the minimum threshold; optionally expose a stricter minimum-range mode later.
- Keep third-party-reported salary distinct from employer-disclosed salary.

### 6.4 Experience filter semantics

Use the existing `requiredExperience`, `graduationEligibilityWording`, job title and JD text. Reuse the current eligibility classifier rather than writing a second independent fresher classifier.

Add a small normalisation helper in `src/domain/jobClassifier.js` or a focused helper in `src/domain/jobIntelligence.js` that returns a consistent experience band plus evidence:
- `fresher`
- `0_1`
- `0_2`
- `1_2`
- `3_plus`
- `unknown`

Do not treat `Entry Level` as proof of zero years. Do not treat missing experience wording as confirmed fresher eligibility. Display the evidence phrase in the job detail drawer.

### 6.5 Source filtering

A canonical job can have multiple `sources[]`. Source filter must match if **any** linked source has the selected provider, not just the first source or the top-level provider.

When merging sources, preserve all source provenance and never remove the original discovery source.

### 6.6 Search scope

Extend search to include:
- Company
- Job title
- Location
- Notes
- Required skills
- Preferred skills
- Required experience
- Source provider
- Subreddit
- Social post text / source author when available

Do not search or display raw compressed JD data. Use `readJobDescription(job)` for the expanded JD when needed.

### 6.7 Filter counts and reset

- Display result count after filters.
- Add a `Clear filters` action.
- Keep selected filters in component state unless existing app preferences already provide a suitable location.
- Ensure clearing filters does not change saved jobs, applications or source configuration.
- Avoid empty results caused by a hidden default filter. Keep full-time default only if that is existing intended behaviour; show the active employment tab clearly.

---

## 7. Job card and detail drawer improvements

**File:** `src/views/mvp/JobsView.jsx`

Keep the current card layout. Add compact metadata only where present:

- Posted date (not first-seen date).
- Discovered date (separate from posted date).
- Experience band and evidence.
- Work mode.
- Source type / platform.
- Social author/account (if supplied).
- Social lead type (job post / referral / hiring signal / needs review).
- Verification label.
- Application state.

For a social post:
- Show `Social lead — unverified` until employer/application page is checked.
- Provide `Open original post`.
- Provide `Open employer application` only if an actual application URL exists.
- Provide `Verify lead` action using the existing verification update mechanism.
- Do not label a Reddit/X/Instagram post as `auto_verified` merely because it was fetched successfully.

In the detail drawer, add a **Discovery & Contacts** area or extend the existing Fit & Provenance tab:
- Original post URL.
- Employer application URL.
- Source author.
- Subreddit/account.
- Post date.
- Discovery timestamp.
- Source verification state.
- Related outreach contacts.

Do not remove current Fit & Provenance, Local AI & Drafts, or Prep/Salary/JD tabs.

---

## 8. Ranking and Top 10 — preserve current scoring

**Files:**
- `src/domain/jobScoring.js`
- `src/components/shared/Top10JobsPanel.jsx`
- `docs/implementation/TOP10_SCORING_RUBRIC.md`

Do not replace the current 100-point scoring weights or Top 10 algorithm as part of this work.

The current scoring is already explainable and appropriately prioritises eligibility, role fit, Bangalore/location, freshness, verified skills, compensation and source quality.

Changes required:
1. Ensure social-lead records cannot receive the same source-quality score as verified employer ATS listings just because a social endpoint returned HTTP 200.
2. A successful fetch means the source endpoint worked; it does not mean the vacancy or employer is verified.
3. Social posts should remain eligible for a separate `Social Leads` queue, but should not enter Top 10 application recommendations until they meet the existing eligibility and verification rules.
4. Keep salary-unknown jobs visible; current zero compensation bonus is acceptable.
5. Do not hard-exclude all jobs below ₹7 LPA from the main feed.
6. Keep the existing applied/closed/expired exclusions and no-padding rule.
7. Add source/verification explanation to the score breakdown only if the current component can show it without changing the scoring contract.

If any scoring logic changes, update `TOP10_SCORING_RUBRIC.md` and the existing unit tests in the same commit.

---

## 9. Referral and networking workflow

**Files:**
- `src/views/mvp/JobsView.jsx`
- `src/views/mvp/OutreachView.jsx`
- `src/domain/canonicalModel.js` / validation only if needed
- `src/utils/csv.js` only if an existing parser cannot support the required CSV import

The repository already has an Outreach route and persisted `state.outreach` records. Extend it; do not create another contact database or a new route.

### 9.1 Link contacts to jobs

Add optional fields to outreach contact records:
- `jobId` / `canonicalJobId`
- `jobUrl`
- `relationshipContext` (e.g. KIIT alumni, existing connection, employee, recruiter, hiring manager, founder)
- `discoverySource`
- `messageDraft`
- `lastContactedAt`
- `nextFollowUpAt`

Keep current fields and stages backward compatible. Existing contacts without a job link must continue to render normally.

Add an action on the job detail drawer: **Add related contact**. It should open the existing Outreach contact form with company, role and job link prefilled.

Add a reverse link on Outreach contact cards to open the linked job when it still exists.

### 9.2 Contact priority and candidate research

Support these contact categories:
- Existing LinkedIn connection.
- KIIT alumnus.
- Employee.
- Recently hired employee.
- Recruiter.
- Hiring manager.
- Founder.
- Other.

Do not automatically scrape or harvest personal data. Contacts are added through:
- User's own LinkedIn connections CSV export.
- Manual public profile URL entry.
- User-supplied contact details.
- A supported authorised integration if one is deliberately configured later.

### 9.3 LinkedIn connections CSV import

Use the user's own LinkedIn data export; do not use browser cookies or scrape the LinkedIn website.

Add an optional CSV import flow in Outreach:
1. Upload/select a LinkedIn connections CSV.
2. Preview the detected columns and records.
3. Let the user map name, company, position, profile URL and connected-on fields.
4. Deduplicate by normalised profile URL; fallback to name + company only for review, not silent merge.
5. Preview new contacts and skipped duplicates.
6. Import only after explicit confirmation.
7. Preserve existing outreach stages, notes and contact history.

Do not claim to analyse all LinkedIn connections if the export does not include all of them. Show imported row count and skipped count.

### 9.4 Company match suggestions

For a selected job, compare its company against the imported contacts' current company field. Show:
- Exact company matches.
- KIIT alumni matches if the CSV/profile data explicitly includes the education affiliation (do not infer).
- Existing contacts at that employer.
- Manually added recruiter/hiring manager contacts.

Do not claim a person is a hiring manager or recently hired unless that information is provided or verified. Add a `Research needed` state.

### 9.5 Personalised outreach drafts

Improve the existing template composer using observable professional context, not personality stereotypes.

Draft variants:
- Existing connection: reference the real existing connection.
- KIIT alumnus: reference KIIT only when verified.
- Recently joined employee: congratulate only when the joining information is confirmed.
- Technical employee: mention a relevant public technical post/project only when the user supplies or verifies it.
- Recruiter: concise role, graduation year, relevant skills, resume/profile link and a clear question.
- Founder/hiring manager: concise intro, relevant project/experience and specific opening.

Message rules:
- No invented mutual connections.
- No invented shared interests.
- No false claims of having read a post.
- No mass-generated generic spam.
- Draft only; user reviews and sends manually.
- Never automate LinkedIn/X/Reddit/Instagram DMs.

The current `OutreachView.jsx` already requires the user to fill project/experience and team/product/role before copying. Preserve that guard or improve it.

### 9.6 Outreach pipeline

Preserve existing stages:
- Identified
- Connection Requested
- Connected
- Conversation Started
- Referral Requested
- Referred
- No Response
- Closed

Add follow-up reminders only if the existing Today/Outreach components can display them without breaking current workflows.

Track which job the contact relates to so referral activity can be measured per opportunity.

---

## 10. Data model and persistence safety

**Files:**
- `src/domain/canonicalModel.js`
- `src/domain/validation.js`
- `src/utils/storage.js`
- `src/services/dataAccess.js`
- `src/domain/migrations.js` only if genuinely required

Prefer optional, additive properties on existing Job, JobSource and Outreach records. Avoid a schema bump if the existing validator safely permits unknown optional fields and old records remain valid.

If the validator requires explicit fields:
- Add optional validation for new metadata.
- Keep old records valid.
- Add a migration only if a structural change is unavoidable.
- Keep schema version handling consistent with the current `SCHEMA_VERSION` (currently `2027.4` in canonicalModel).
- Do not introduce a new localStorage key.
- Do not write directly to localStorage from JobsView or OutreachView.

Potential optional Job/JobSource metadata:
- `leadKind`
- `sourceAuthor`
- `sourceAccount`
- `sourcePostId`
- `sourcePostedAt`
- `employerIdentityStatus`
- `leadReviewStatus`
- `experienceBand`
- `experienceEvidence`

Potential optional app preferences:
- `enabledRedditCommunities`
- `socialSearches`
- `includeRedditInScan`

Use existing state defaults and mutation/persistence service. Do not persist ephemeral filter selections unless explicitly required.

---

## 11. Security, privacy and platform constraints

- Never put LinkedIn, X, Reddit, Instagram or YouTube private credentials in client-side source code.
- Never scrape logged-in pages or bypass bot protections.
- Respect platform rate limits and HTTP 403/429 responses.
- Do not automatically send messages or connection requests.
- Sanitize URLs before rendering/opening; use safe external-link attributes.
- Treat post text and external profile data as untrusted content.
- Do not inject social post HTML.
- Do not infer sensitive personal attributes.
- Store only the contact information the user intentionally imports or enters.
- Make the source capability and verification state visible.
- Do not label a source healthy merely because the UI shortcut opens.
- Do not label a job verified merely because the social post was retrieved.

---

## 12. Exact file-by-file change map

| File | Required change |
|---|---|
| `src/integrations/sources/discoverAllSources.js` | Extend capability manifest; add multi-community Reddit wrapper; keep existing ATS/YC discovery intact |
| `src/integrations/sources/reddit.js` | Preserve single-subreddit API; add wrapper, bounded concurrency, per-community reporting, lead classification and safe metadata |
| `scripts/fetch-jobs.mjs` | Add optional Reddit community collection into existing `nextJobs` and `nextHealth`; preserve existing output files, ATS loop, dedup and retention |
| `.github/workflows/fetch-jobs.yml` | Change only if required to support current scheduled workflow; do not create another workflow |
| `src/domain/canonicalModel.js` | Add provider inference and optional source metadata; preserve canonical IDs and existing entities |
| `src/domain/jobClassifier.js` | Add/reuse experience-band helper only; do not fork fresher eligibility rules |
| `src/domain/jobDeduplication.js` | Change only if new social metadata reveals a real collision; preserve the five-tier order and add tests |
| `src/domain/jobRefresh.js` | Ensure new social metadata/source provenance merges non-destructively and user-owned application/outreach state is retained |
| `src/domain/jobScoring.js` | Prevent fetched-but-unverified social posts from being treated as verified source quality; preserve weights and exclusions |
| `src/integrations/sources/emailAlerts.js` | Add explicit StartupArena detection only when reliable; preserve existing provider parsing |
| `src/views/mvp/JobsView.jsx` | Add source presets, Social Hiring tab, source/work-mode/experience/freshness/status/application/salary filters, expanded search and job-linked contact action |
| `src/views/mvp/OutreachView.jsx` | Add optional job linking, LinkedIn CSV import preview, company match suggestions and context-based draft variants |
| `src/utils/csv.js` | Reuse existing CSV utilities; add LinkedIn export parsing only if current utilities do not support robust header mapping |
| `src/domain/validation.js` | Validate optional fields if required by current entity validation |
| `src/utils/storage.js` / `src/services/dataAccess.js` | Only add defaults/migration through the existing persistence boundary if required |
| `tests/unit/*` | Add unit coverage described below |
| `tests/e2e/*` | Add user-flow coverage described below |
| `docs/implementation/TOP10_SCORING_RUBRIC.md` | Update only if ranking behaviour changes |
| `changes.md` | This implementation plan |

Do not edit `src/App.jsx`, route definitions or shell navigation unless the existing Jobs/Outreach routes cannot expose the new UI. The required features should fit inside existing routes.

---

## 13. Test plan and acceptance criteria

Run all existing checks:
- `npm run lint`
- `npm run test`
- `npm run test:e2e`
- `npm run build`

Add or extend tests:

### Reddit and source discovery
- Single-subreddit `fetchRedditJobs()` existing tests continue to pass.
- Multi-subreddit wrapper returns jobs from successful communities when one community returns 403/429.
- 403/429 is shown as blocked/rate-limited, not healthy empty.
- Per-community source health is preserved.
- Search post that is a discussion is not classified as a confirmed vacancy.
- Referral-only post becomes a referral lead, not an application-ready job.
- A social post has original permalink and source provider metadata.
- No source failure deletes old jobs.
- Existing ATS and YC discovery results remain unchanged.

### Canonical merge and dedup
- A social source discovered for an existing ATS job links as a second JobSource.
- Existing ATS official application URL remains preferred.
- Two unrelated Reddit posts with unknown company do not merge because of a generic placeholder company.
- A repost with a genuinely different requisition/post ID can be retained as a distinct lead.
- Existing applied/saved/rejected state and notes survive feed refresh.
- Existing possible-duplicate review behaviour remains intact.

### Filters
- Source filter matches any linked source in `sources[]`.
- Work-mode filter handles unknown safely.
- Experience filter distinguishes explicit fresher wording from unknown.
- Posting-age filter uses posting timestamp, not first-seen timestamp, when available.
- Salary threshold does not silently remove undisclosed salary when the include-undisclosed toggle is enabled.
- Numeric salary comparison uses normalized values only.
- Application filter correctly identifies saved vs submitted applications.
- Search includes skills, JD text, source and social metadata.
- Clear filters resets only filters.
- Existing employment, city, role, eligibility, verification and match-tier filters continue working.

### Outreach
- Existing contacts without job IDs render unchanged.
- New contacts can link to a canonical job.
- Job detail action opens prefilled Outreach form.
- LinkedIn CSV import previews rows and duplicate counts before committing.
- Duplicate import does not erase contact stage, notes or prior messages.
- No automated messaging is triggered.
- Draft generation never invents mutual connections, alumni links or profile activity.

### UI / end-to-end
- Existing Jobs route, card test IDs and application promotion flow remain functional.
- Existing Top 10 Today panel remains present and unchanged in layout.
- Existing manual capture, alert import, source health, Company Seed and LinkedIn shortcut data remain available.
- Social Hiring tab opens X search shortcuts and Reddit community shortcuts.
- A social lead can be captured and reviewed without falsely appearing verified.
- Jobs saved to Applications still use the existing application pipeline.

---

## 14. Recommended implementation order

Implement in small, reviewable commits:

### Phase 1 — Safe source identity and capture
1. Add provider IDs/labels and URL inference.
2. Add quick-capture presets for Wellfound, Instahyre, StartupArena, Hirist, Reddit, X and DailyFreshJobs.
3. Generalise LinkedIn Shortcuts to Social Hiring while retaining existing saved LinkedIn shortcut data.
4. Add X saved-search links and manual social post capture.
5. Add Instagram manual capture.
6. Keep all these sources honestly marked manual/alert-only.

### Phase 2 — Reddit extension
1. Add multi-community wrapper around the existing Reddit fetcher.
2. Add per-subreddit health reports.
3. Add lead classification and preserve source post metadata.
4. Enable it in local scan behind a setting.
5. Integrate scheduled Reddit collection into the existing fetch script only if endpoint reliability is acceptable.
6. Test partial failures and retention.

### Phase 3 — Better filters and cards
1. Add source filter.
2. Add work-mode filter.
3. Add experience-band filter using existing eligibility evidence.
4. Add posting age and active/application state filters.
5. Add numeric salary threshold and include-undisclosed toggle.
6. Expand search scope and add clear-filter/result-count behaviour.
7. Add social provenance metadata to existing cards/drawer.

### Phase 4 — Job-linked outreach
1. Extend existing outreach records with optional canonical job link.
2. Add job → contact action.
3. Add LinkedIn CSV import preview and safe dedup.
4. Add observable-context message draft variants.
5. Add company match suggestions and follow-up tracking.

### Phase 5 — Verification
1. Run unit tests, E2E, lint and production build.
2. Confirm no localStorage key/schema regression.
3. Confirm existing ATS feed still refreshes and merges.
4. Confirm deployed static feed paths are unchanged.
5. Confirm source health never overstates coverage.
6. Update documentation and report precisely which sources are automated, manual, alert-based or unavailable.

---

## 15. Definition of done

This work is complete only when:

- Existing ATS fetching still works exactly as before.
- Existing feed files and scheduled workflow remain in use.
- Wellfound, Instahyre and Hirist continue to use alert/manual capture.
- StartupArena and DailyFreshJobs are available as explicit capture sources without false automation claims.
- X has useful saved Latest-search shortcuts and a manual capture path.
- Reddit supports multiple configurable communities with per-community health and safe partial-failure handling.
- Social posts are represented as unverified leads until reviewed.
- Existing canonical deduplication and source provenance are preserved.
- Filters are materially more useful without excluding all undisclosed or sub-₹7 LPA opportunities by default.
- Top 10 scoring remains explainable and its existing weights are not casually replaced.
- Outreach contacts can be linked to jobs and imported from the user's own LinkedIn CSV with preview.
- No automated DMs or connection requests are sent.
- Existing applications, notes, saved states and user data survive every refresh.
- All tests, lint and build pass.

**Final instruction to the coding agent:** Make the smallest compatible changes that satisfy this document. Inspect and reuse the existing functions before creating new ones. If a requested source cannot be accessed through a permitted and reliable method, implement the honest saved-search/manual-capture fallback and document the limitation. Do not invent an API, scrape around a block, or rewrite the working fetch architecture.


---

## 16. Mandatory CI repair — Fetch Verified ATS Jobs workflow is failing

**This is a confirmed existing production-workflow failure, not a hypothetical improvement. Fix it before adding new job sources.**

### 16.1 Evidence from GitHub Actions

The scheduled workflow `.github/workflows/fetch-jobs.yml` has failed repeatedly:

- Run #5, commit `1b4f0dfbb84abc6e2f3cae9fe321f0f9ff031b14`, failed on 2026-12-06.
- Run #6, commit `9dff2c6e6e477fd2d1f1cc5303daf9f8c904f375`, failed on 2026-12-07.
- Both failures stop at the `Fetch verified ATS feeds` step before any ATS request is made.
- Exact fatal error:

```
Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'lz-string'
imported from src/utils/jdCompression.js
code: ERR_MODULE_NOT_FOUND
Node.js v20.20.2
Process completed with exit code 1.
```

The dependency is already declared in `package.json` and `package-lock.json`. The scheduled workflow is simply executing `node scripts/fetch-jobs.mjs` without first installing npm dependencies. `actions/setup-node` with `cache: npm` configures/restores the npm cache; it does **not** install project dependencies.

The screenshot's Node.js 20 deprecation warning is separate and non-fatal. GitHub reports that the current `actions/checkout@v4` and `actions/setup-node@v4` action runtimes target Node 20 and are being forced onto Node 24. Clean this up as part of the workflow repair, but do not mistake it for the cause of the failed job.

### 16.2 Exact required fix

**File:** `.github/workflows/fetch-jobs.yml`

Keep the current workflow name, cron schedule, manual dispatch trigger, job name, permissions, fetch script, and feed output paths.

Update the action versions to Node-24-compatible maintained major versions:
- `actions/checkout@v5`
- `actions/setup-node@v6`

Set the project runtime to Node 24 in `setup-node` and retain npm caching.

**Insert a dependency-install step after Setup Node.js and before running the fetch script:**

```yaml
      - name: Install dependencies
        run: npm ci
```

The resulting step order must be:

1. Checkout repository.
2. Setup Node.js 24 with npm cache.
3. Install dependencies using `npm ci`.
4. Run the existing `node scripts/fetch-jobs.mjs`.
5. Commit updated feed datasets if changed.

Use `npm ci`, not `npm install`: the committed `package-lock.json` is the reproducible dependency contract. Do not add a second package manager or install only `lz-string` manually. The fetch script imports modules which transitively depend on project packages; install the full locked dependency tree.

### 16.3 Repair the CI workflow consistently

**File:** `.github/workflows/ci.yml`

This workflow already has an `npm ci` step, so it does not share the missing-dependency bug. However, it uses the same deprecated action majors and Node 20 runtime.

Update it consistently:
- `actions/checkout@v5`
- `actions/setup-node@v6`
- `node-version: 24`

Keep its existing `npm ci`, lint, Vitest, Playwright Chromium install, E2E and production build steps. Do not remove or weaken any test to make the workflow green.

### 16.4 Add a preflight dependency check

**File:** `scripts/fetch-jobs.mjs` (or a small dedicated preflight script if this fits the repository's conventions better)

Add a clear early dependency/preflight check only if it can be implemented without duplicating package-manager behaviour. The normal workflow should install dependencies with `npm ci`; the fetch script should not attempt to install packages itself.

If a dependency is absent, fail with an actionable message such as:

```
Dependencies are not installed. Run npm ci before running the ATS feed fetch.
```

Do not catch and suppress `ERR_MODULE_NOT_FOUND` and then continue with an empty feed. A missing dependency must fail loudly before writing any output files.

### 16.5 Preserve feed safety

The workflow repair must not change the ATS data collection logic.

- Do not edit the ATS provider adapters to work around the missing package.
- Do not remove the `lz-string` dependency or rewrite JD compression as part of this fix.
- Do not replace compressed JDs with empty strings.
- Do not write empty feed files after an import/dependency failure.
- Do not change the deduplication, source-health or retention logic.
- The existing commit step must continue to commit only the six existing feed data files.
- Keep `contents: write` permission because the workflow pushes updated feed snapshots.

### 16.6 CI acceptance tests

After updating both workflow files:

1. Run `npm ci` from a clean checkout using Node 24.
2. Run `node scripts/fetch-jobs.mjs` and confirm the `lz-string` import resolves.
3. Confirm the script completes and writes the expected public and data mirror files.
4. Confirm a dependency-install failure stops before the fetch script and does not overwrite the last good feed.
5. Run `npm run lint`.
6. Run `npm run test`.
7. Run `npx playwright install --with-deps chromium`.
8. Run `npm run test:e2e`.
9. Run `npm run build`.
10. Trigger **Fetch Verified ATS Jobs** manually from GitHub Actions and verify the complete workflow is green.
11. Confirm the commit step still behaves correctly when there are no feed changes.
12. Confirm both scheduled and manual-dispatch runs work.

Do not mark this repair complete merely because the CI workflow is green. The **Fetch Verified ATS Jobs** workflow itself must pass, because it is the workflow that maintains the live job feed.

### 16.7 Priority

This is **P0 — fix before all source expansion and Jobs UI work**. Until this scheduled workflow works, the live feed can become stale even though the app itself loads correctly.


---

## 17. P0 — Repair the failing GitHub Actions feed workflow

**Evidence from the supplied screenshots and current repository files:**

- GitHub Actions run **Fetch Verified ATS Jobs #5** failed in the single `fetch` job.
- The job ended with `Process completed with exit code 1` after approximately 8 seconds.
- The workflow file `.github/workflows/fetch-jobs.yml` checks out the repository and configures Node, then immediately runs `node scripts/fetch-jobs.mjs`.
- The workflow currently has **no `npm ci` or `npm install` step**.
- The repository has a `package-lock.json` and `package.json`, so its dependencies are expected to be installed reproducibly with `npm ci`.
- The warning about Node.js 20 deprecation is a separate runtime-maintenance warning. It should be addressed, but it is not by itself proof of the process exit cause.

The screenshot does not expose the expanded failing-step log, so the exact thrown exception is not visible. The missing dependency-install step is a concrete workflow defect and the first repair to make. Do not claim the precise runtime exception is confirmed until the next run's log verifies it.

### 17.1 Exact file to change

**File:** `.github/workflows/fetch-jobs.yml`

Current order:
1. Checkout repository.
2. Setup Node.js 20 with npm cache.
3. Run `node scripts/fetch-jobs.mjs`.
4. Commit feed files.

Required order:
1. Checkout repository.
2. Setup Node.js 24 with npm cache.
3. Install exact locked dependencies using `npm ci`.
4. Run the existing fetch script.
5. Commit feed files exactly as currently done.

Use this workflow structure (retain the existing cron schedule and manual dispatch triggers):

```yaml
name: Fetch Verified ATS Jobs

on:
  schedule:
    - cron: '30 1 * * *'
  workflow_dispatch:

permissions:
  contents: write

jobs:
  fetch:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: package-lock.json

      - name: Install locked dependencies
        run: npm ci

      - name: Fetch verified ATS feeds
        run: node scripts/fetch-jobs.mjs

      - name: Commit updated feed datasets if changed
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add public/data/jobs_feed.json public/data/source_health.json public/data/failed_fetches.json data/jobs.feed.json data/source-health.json data/failed-fetches.json
          if ! git diff --staged --quiet; then
            git commit -m "chore(feeds): refresh verified ATS job feeds"
            git push
          else
            echo "No feed changes to commit."
          fi
```

Do not add `npm install`; use `npm ci` so the workflow installs exactly what is recorded in the committed lockfile. Do not remove the npm cache.

### 17.2 Why Node 24

The screenshot explicitly shows GitHub's warning that Node.js 20 is deprecated and JavaScript actions targeting Node 20 are being forced to Node 24. Update the workflow's setup-node runtime to Node 24 to align the job runtime with the current Actions runtime and avoid relying on deprecated Node 20 behaviour.

Do not upgrade every GitHub Action major version just to silence the warning. Keep `actions/checkout@v4` and `actions/setup-node@v4` unless their official compatibility documentation or a subsequent Actions error requires a version change.

### 17.3 Do not alter the fetcher to hide the failure

**File:** `scripts/fetch-jobs.mjs`

For this CI repair, do not rewrite:
- The ATS provider loop.
- The source registry contract.
- Provider endpoints or response normalisation.
- Existing filtering, canonical deduplication or previous-feed retention.
- Output JSON schemas or the six committed feed paths.

Do not catch a missing-module error and continue with an empty feed. Do not write empty output files if dependency installation or module loading fails. The existing last-good feed must remain intact when the script cannot start.

### 17.4 Verify the actual root cause from the next run

After committing the workflow change:

1. Open **Actions → Fetch Verified ATS Jobs → latest run → fetch → Fetch verified ATS feeds**.
2. If the run still fails, expand the failing step and read the first Node.js exception above `Process completed with exit code 1`.
3. Fix that specific exception; do not guess based on the Node deprecation warning.
4. Confirm the `npm ci` step succeeds before diagnosing the fetcher.
5. Confirm the fetch step reaches its final summary line and writes all six expected feed files.
6. Confirm the commit step either commits changed feed snapshots or prints `No feed changes to commit.`.

### 17.5 CI acceptance criteria

The workflow repair is complete only when:
- Node setup uses Node 24.
- `npm ci` succeeds from a clean GitHub Actions checkout.
- `node scripts/fetch-jobs.mjs` exits with code 0.
- The feed, source-health and failed-fetch JSON files are written to both existing `data/` and `public/data/` locations.
- Existing feed records are retained when individual ATS sources fail.
- The Git commit step works with `contents: write`.
- A manual workflow-dispatch run completes green.
- A subsequent scheduled run uses the same successful workflow.

**Priority:** P0. Fix this before adding new providers or expanding Reddit/social discovery. A broken scheduled fetch makes every later Jobs Finder improvement less useful because the underlying feed will become stale.
