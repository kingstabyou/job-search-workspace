# Europass CV (one to two pages, LuaLaTeX)

For markets where employers expect the Europass layout (some European countries; `/market-setup` records the norm in `07-markets/<cc>/market.md`). Everywhere else the one-page Modern Deedy resume is the default. Uses the CTAN `europasscv` class, which ships with MiKTeX and TeX Live, so this folder carries no class or fonts.

`resume.tex` here is a **fictional sample**. A master Europass CV is `02-resume/resume-europass.tex`; an application's is `03-applications/<slug>/resume-europass.tex`. Build:

    python tools/build_resume.py --template europass               # master
    python tools/build_resume.py <slug> --template europass        # one application

`template.json` sets LuaLaTeX, two runs (the footer's "Page 1 / N" needs a second pass) and up to two pages. The PDF lands beside the source as `resume-europass.pdf`. `tools/resume_check.py` parses the Deedy macros; for a Europass CV run it with `--pdf` for the parse and keyword checks only, and judge layout by eye.

## Style rules

- Section order: personal information, Position, work authorisation, Work experience, Education and training, Personal skills.
- Dates in the left column as `Jan 2023 -- Oct 2026` (four-digit years).
- Each job: `\ecvtitle{dates}{title}`, then `\ecvitem{}{employer, city, country}`, bullets in `ecvitemize`, then a "Business or sector" line.
- Degrees use `\ecvtitlelevel` with their EQF level (Master's = 7, Bachelor's = 6).
- Languages use the CEFR grid; only levels recorded in `profile.md`.
- Date of birth, nationality and photo are country-dependent: include them only where the market's norms expect them.
- The same truth rules as every resume (`framework/resume-rules.md`): every bullet traces to a confirmed fact.

## Known pitfalls

- One pass prints "??" in the footer; the build runs two.
- The footer prints the compile date unless `\date{}` is set empty.
- `_`, `&` and `%` in content must be escaped (`\_`, `\&`, `\%`).
- `nologo` drops the Europass logo, which adds nothing for the reader.
