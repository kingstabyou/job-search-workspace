# 07 - Markets (personal, git-ignored)

Written by `/market-setup`, one folder per target country (`<cc>` = ISO 3166-1 alpha-2 code in lower case):

| File | Holds |
| --- | --- |
| `<cc>/market.md` | Job boards and how each can be reached legally, ATS platforms, work-authorization routes and public sponsor data, language, application norms, salary sources. Every row has a source and a Verified date |
| `<cc>/employers.md` | Seed employers: careers page, ATS and board id, sponsorship evidence |
| `<cc>/search-plan.md` | The candidate's queries, cities, calls per board, screening stages, gates and build-out checklist |

`market.md` is general research with no personal data, so it could be shared or contributed back after `python tools/privacy_check.py`; the folder as a whole stays ignored because the search plan is personal.

`/market-setup status` lists every country with its last check; `/market-setup refresh <country>` re-checks rows older than 90 days.

Only this README is tracked by git.
