# Company Registry & Public ATS Verification Report

**Unit:** UNIT 04 — Company registry and public ATS discovery  
**Registry File:** `data/companies.seed.json` (44 candidate entries)  
**Last Verified:** 2026-12-05

---

## 1. Summary Counts

| Source Status | Count | Meaning |
|---|---|---|
| `verified_active` | **8** | Official careers URL verified AND public ATS JSON endpoint live-tested (HTTP 200 + validated schema) |
| `manual_only` | **29** | Official careers URL verified (HTTP 200 HTML or Workday portal); no public ATS JSON endpoint exposed — manual URL/JD capture only |
| `unverified` | **5** | Automated HTTP check timed out, returned 403 bot block, or candidate URL returned 404 in prior check — requires manual browser check |
| `failed` | **2** | Candidate careers URL returned HTTP 404 or 410 on 2026-12-05 (`100ms`, `6sense`) |
| **Total** | **44** | Within PRD §5.12 target range (30–50 companies) |

---

## 2. Verified Active Public ATS Feeds (8)

All 8 slugs were verified directly from official company career pages and live-tested on `2026-12-05`:

| Company | ATS Provider | Exact Board Identifier | Primary Locations | Live Test Result (2026-12-05) |
|---|---|---|---|---|
| Freshworks | `smartrecruiters` | `Freshworks` | Bengaluru, Hyderabad | HTTP 200 (20 postings in page 1) |
| Razorpay | `greenhouse` | `razorpaysoftwareprivatelimited` | Bengaluru | HTTP 200 (16 jobs) |
| Groww | `greenhouse` | `groww` | Bengaluru | HTTP 200 (9 jobs) |
| CloudSEK | `greenhouse` | `cloudsek` | Bengaluru | HTTP 200 (18 jobs, 13 Bengaluru) |
| CRED | `lever` | `cred` | Bengaluru | HTTP 200 (11 jobs) |
| Meesho | `lever` | `meesho` | Bengaluru, Hyderabad | HTTP 200 (60 jobs) |
| Zeta | `lever` | `zeta` | Bengaluru, Hyderabad | HTTP 200 (37 jobs) |
| CodeRabbit | `ashby` | `coderabbit` | Bengaluru | HTTP 200 (59 jobs, 7 Bengaluru/Remote) |

---

## 3. Manual-Only Portals (29) — Why Automated Feeds Are Excluded

- **Custom / Proprietary Career Portals (HTTP 200 HTML, no public JSON ATS board found):** PhonePe, Flipkart, Swiggy, BrowserStack, Atlan, Celonis, Microsoft, Google, Amazon, SAP Labs India, Oracle, Tiger Analytics, Tredence, Goldman Sachs, JPMorgan Chase, Accenture, Cognizant, LTIMindtree, Mphasis, Honeywell.
- **Workday-Backed Portals (HTML / HTTP 429 rate-limited, no unsupported scraping):** Fractal Analytics, Quantiphi, Walmart Global Tech, Target, Deutsche Bank, Qualcomm, Siemens, Salesforce, NVIDIA.

All 29 remain usable via Unit 03's manual URL/pasted-JD capture workflow.

---

## 4. Unverified & Failed Entries (7) — Never Shown as Live Feeds

- **Unverified (5):**
  - `Zoho`: HTTP fetch failed (status 0) on 2026-12-03; requires manual browser verification.
  - `LatentView Analytics`: Candidate `/careers/` URL returned HTTP 404 on 2026-12-03.
  - `American Express`: HTTP request timed out (status 0) on 2026-12-03.
  - `Infosys`: `career.infosys.com` returned HTTP 403 automated block on 2026-12-03.
  - `TCS`: `tcs.com/careers` returned HTTP 403 automated block on 2026-12-03.
- **Failed (2):**
  - `100ms`: Candidate `https://www.100ms.live/careers` returned HTTP 404 on 2026-12-05.
  - `6sense`: Candidate `https://6sense.com/company/careers/` returned HTTP 410 on 2026-12-05.
