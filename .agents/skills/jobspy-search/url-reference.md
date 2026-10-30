# JobSpy Search - Reference

Data source: [python-jobspy](https://pypi.org/project/python-jobspy/) 1.2.0 (GitHub release 2026-10-02 by maintainer `kirkwat`, repo `speedyapply/JobSpy`). It scrapes the boards itself; this skill does not call Indeed or Glassdoor directly, so there are no parsing anchors to maintain here. When results break, upgrade JobSpy.

## Why 1.2.0

- 1.1.82 (2025-07-28) pins `numpy==1.26.3` (no Python 3.14 wheels) and depends on `tls-client`; its Glassdoor scraper was broken.
- 1.2.0 (2026-10-02): "Installs on Python 3.13 and 3.14; dependency pins removed", "Glassdoor ... return jobs again", new `fetch_description` flag.
- 1.3.0 (2026-10-08) was only nine days old at setup; skipped until it has a track record.

## scrape_jobs arguments used

| Argument | From flag | Value |
|----------|-----------|-------|
| `site_name` | `--sites` | list, default `["indeed", "glassdoor"]` |
| `search_term` | `--query` | string |
| `location` | `--location` | default: the `--country` value |
| `results_wanted` | `--limit` | per site, default 20, max 50 |
| `hours_old` | `--jobage` | days x 24 |
| `is_remote` | `--remote` | bool |
| `job_type` | `--job-type` | fulltime / parttime / contract / internship |
| `fetch_description` | `--fetch-description` | bool |
| `country_indeed` | `--country` | required; python-jobspy country name (Indeed and Glassdoor country) |
| `description_format` | fixed | `"markdown"` |

## Output columns (1.2.0)

`id, site, job_url, job_url_direct, title, company, location, date_posted, job_type, salary_source, interval, min_amount, max_amount, currency, is_remote, job_level, job_function, listing_type, emails, description, company_industry, company_url, company_logo, company_url_direct, company_addresses, company_num_employees, company_revenue, company_description, skills, experience_range, company_rating, company_reviews_count, vacancy_count, work_from_home_type`

Ids: Indeed `in-<jk>` (`https://<cc>.indeed.com/viewjob?jk=<jk>`), Glassdoor `gd-<jl>` (`https://www.glassdoor.<tld>/job-listing/j?jl=<jl>`).

Observed 2026-10-17 (Canada): Indeed rows carry `description` and often `job_url_direct` (employer careers page); Glassdoor rows have `description: null` and `listing_type: "sponsored"` on paid placements.
