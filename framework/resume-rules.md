# Resume rules

How a resume is written in this workspace. `/apply` follows this file for every tailored resume and for the master; `tools/resume_check.py` checks the measurable parts. The candidate's own `03-applications/resume-review-ledger.md` adds rules learned from real reviews and overrides these where they disagree.

## Truth first

1. **Every claim traces to the career facts.** Bullets come from `01-career-facts/knowledge-base/*.md` and `confirmed` facts in `fact-ledger.md`; skills only from `skills.md` rows marked claimable. An `open` or `superseded` fact is never on the page, and nothing on the application's **Cannot claim** list becomes a bullet or a skill. The one opt-in exception is a siloed skill (`framework/siloed-skills.md`): asked for by the candidate for one application, registered, in a skills line only.
2. **The candidate's words, not stronger ones.** Never round a number up ("about 15", not "15+"), escalate a scope word ("contributed" is not "led") or add a plausible result. "Drove" or "Owned" rather than "Led" unless people reported to them.
3. **A reviewer's or tool's rewrite that changes a fact is rejected.** Keep its signal (unclear, jargon, no outcome) and fix it with true words.
4. **Skills they can defend for two minutes.** If the candidate couldn't answer a follow-up question on it, it isn't listed (`skills.md` defend test).
5. **Missing numbers become questions, not estimates.** Ask; record the answer in the ledger first; then use it.

## Shape

6. **One page** for most roles (the build reports `Pages: 1`; the goal is set per template in `templates/resume/<name>/template.json`). Two pages only when the market's norms say so (`07-markets/<cc>/market.md`) or the candidate has the experience to fill them with relevant work.
7. **No summary paragraph** unless it carries something the bullets can't (a career change, a relocation). A **one-line headline** under the name echoes the posting's title and two or three of its main skills ("Backend Software Engineer | Java, Spring Boot, REST APIs"). Never change the official job titles themselves.
8. **Bullets per role:** 4-5 for a main role of three or more years (grouped under project sub-headings when they are different projects), up to 5 for a one-year role, 2-3 for older roles. Drop old roles that add little and spend the space on the roles that matter.
9. **One or two lines per bullet**, under about 32 words. No bullet ends on a near-empty last line (one or two words): it costs a full line; trim until it ends on a full line.
10. **Reverse chronological order**, standard headings (Work Experience, Skills, Education, Projects), in the section order `targets.md` § Resume preferences records.

## Wording

11. **Accomplishment, not duty:** action + what changed + how much or for whom. "Built X so that Y" beats "Responsible for X".
12. **Back speed or impact claims with how they were validated** ("validated on 30 real cases") rather than an invented percentage. "Adopted by the team" beats a weak small number.
13. **Vary the opening verbs** (none more than twice) and use past tense for past roles.
14. **Translate jargon for a non-specialist reader:** the recruiter reads first. Spell out each acronym once.
15. **Use the posting's own term where it is truthfully the same thing** ("RESTful" if the posting says RESTful and the work was REST APIs). Put key terms in bullets and sub-headings, not only in Skills. **Never mirror the posting tightly** and never stuff: a genuine gap stays visible.
16. **When AI tooling or agentic coding appears, name the tool** (e.g. Claude Code), and when a word like "agent" means something else, rename it ("background job").
17. **No em dashes, buzzwords, filler or pronouns** (the checker lists them).

## Parse-safe text

18. **No math-font symbols:** write `\abt` or "about", "to", `\textbar{}`, never `$\sim$`, `$\rightarrow$`, `$|$`.
19. **Dates with four-digit years and an ASCII hyphen:** "Jan 2023 - Oct 2026", "Jan 2022 - Present", the same format everywhere.
20. **Contact details as literal text:** email, phone, city, and full link addresses (linkedin.com/in/..., github.com/...), not icons or link text alone.
21. **Single column, no tables for content, no text in images, no headers or footers.**

## Spelling

22. Match the market: -ize for US and Canadian postings, -ise for UK, Australian and most Commonwealth postings (`market.md` norms), unless `targets.md` § Resume preferences sets a spelling. One throughout.

## After every build

23. Run the full check suite (`framework/resume-checker.md`): `tools/resume_check.py` after every build, and for an application the screening simulation and the recruiter's read too. Fix every finding the facts support, rebuild and re-run until nothing fixable is left. Log before/after scores and each decision in the review ledger. Keyword gaps go to the application's `best-fit-plan.md`, never onto the resume.
24. Read the PDF itself once: layout, orphaned headings, a bullet's last line.
