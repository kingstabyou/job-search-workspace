# Modern Deedy (one page, XeLaTeX)

The default resume template. `tools/build_resume.py` copies this folder's class, styles and fonts next to the resume being built, compiles it with XeLaTeX and checks it lands on one page (`template.json` can change the engine, page goal or number of runs).

`resume.tex` here is a **fictional sample** ("Alex Example"): it shows every macro and builds out of the box. `/apply master` copies it to `02-resume/resume.tex` and replaces every line with the candidate's confirmed facts.

| Macro | Use |
| --- | --- |
| `\resumeHeading{Company}{Title}{Location}{Mon YYYY - Mon YYYY}` | A role |
| `\jobProject{Title}` | A project sub-heading inside a role (keep its keywords in the bullets too: parsers may drop sub-headings) |
| `\begin{bullets} \item ... \end{bullets}` | Bullets |
| `\singleItem{Group:}{a, b, c}` inside `skillList` | A skills line |
| `\educationHeading{School}{Degree}{Location}{Mon YYYY - Mon YYYY}` | A degree |
| `\abt` | "~" in the text font (never `$\sim$`: parsers drop math-font symbols) |
| `\textbar{}` | A separator in the header |

Parse-safe rules (`framework/resume-rules.md`): four-digit years with an ASCII hyphen, contact details as literal text, single column, no math-font symbols. Licences: `LICENSE` (template, Apache-2.0) and `fonts/*/OFL.txt` (fonts).

To add another template, create a folder beside this one with its class and fonts, a sample `resume.tex` and optionally `template.json`, and build with `--template <name>`. `tools/resume_check.py` parses the macros above; a template with different macros needs its own parsing rules there.
