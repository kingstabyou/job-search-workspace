% harvard-serif.cls — Classic Executive / Finance Serif ATS Resume (Cross-Platform)
% Uses Palatino Linotype on Windows, Palatino on macOS, or TeX Gyre Pagella (bundled in TeX Live / MiKTeX).
% 100% single-column linear ATS text stream, zero ligatures, zero tables.

\ProvidesClass{harvard-serif}[2026/12/09 Classic Executive Serif ATS Resume]
\NeedsTeXFormat{LaTeX2e}
\LoadClass[10pt,letterpaper]{article}

\RequirePackage[english]{babel}
\RequirePackage[left=0.52in,right=0.52in,top=0.40in,bottom=0.40in]{geometry}
\RequirePackage{xcolor}
\RequirePackage{fontspec}
\RequirePackage{titlesec}
\RequirePackage{enumitem}
\RequirePackage[hidelinks]{hyperref}

\definecolor{ink}{HTML}{111111}
\definecolor{body}{HTML}{1C1C1C}
\definecolor{muted}{HTML}{3F3F46}
\definecolor{rulecol}{HTML}{111111}

\IfFontExistsTF{Palatino Linotype}{%
  \setmainfont[Color=1C1C1C,BoldFeatures={Color=111111},Ligatures=NoCommon]{Palatino Linotype}%
}{%
  \IfFontExistsTF{TeX Gyre Pagella}{%
    \setmainfont[Color=1C1C1C,BoldFeatures={Color=111111},Ligatures=NoCommon]{TeX Gyre Pagella}%
  }{%
    \setmainfont[Color=1C1C1C,BoldFeatures={Color=111111},Ligatures=NoCommon]{Latin Modern Roman}%
  }%
}

\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}
\raggedbottom

\titleformat{\section}
  {\fontsize{10.5pt}{12.5pt}\selectfont\bfseries\color{ink}}
  {}
  {0pt}
  {\MakeUppercase}
  [{\vspace{1pt}\color{rulecol}\titlerule[0.8pt]}]
\titlespacing*{\section}{0pt}{6pt}{3.2pt}

\newcommand{\abt}{\textasciitilde}

\newcommand{\resumeHeader}[3]{%
  \begin{center}
    {\fontsize{19pt}{21pt}\selectfont\bfseries\color{ink}\MakeUppercase{#1}}\par\vspace{2pt}
    {\fontsize{10pt}{11.8pt}\selectfont\color{ink} #2}\par\vspace{1.5pt}
    {\fontsize{9.8pt}{11.4pt}\selectfont\color{muted} #3}\par\vspace{2.5pt}
    \color{rulecol}\rule{\textwidth}{0.9pt}\par\vspace{-10.5pt}
    \color{rulecol}\rule{\textwidth}{0.35pt}
  \end{center}
  \vspace{-6pt}
}

\newcommand{\roleHeading}[4]{%
  \vspace{2.2pt}%
  {\fontsize{10.3pt}{12.1pt}\selectfont\textbf{\color{ink}#1}}%
  \hfill%
  {\fontsize{9.9pt}{12.1pt}\selectfont\textbf{\color{ink}#3}}\par%
  {\fontsize{9.9pt}{11.5pt}\selectfont\textit{\color{muted}#2}}%
  \hfill%
  {\fontsize{9.9pt}{11.5pt}\selectfont\textit{\color{muted}#4}}\par%
  \vspace{1.2pt}%
}

\newcommand{\projectHeading}[4]{%
  \vspace{2pt}%
  {\fontsize{10.1pt}{11.9pt}\selectfont\textbf{\color{ink}#1}}%
  {\fontsize{9.8pt}{11.9pt}\selectfont\textit{\color{muted}\ |\ #2}}%
  \hfill%
  {\fontsize{9.8pt}{11.9pt}\selectfont\color{muted}#3\ |\ #4}\par%
  \vspace{1pt}%
}

\newcommand{\eduHeading}[4]{%
  \vspace{1.8pt}%
  {\fontsize{10.1pt}{11.9pt}\selectfont\textbf{\color{ink}#1}}%
  {\fontsize{9.9pt}{11.9pt}\selectfont\color{body},\ #2}%
  \hfill%
  {\fontsize{9.8pt}{11.9pt}\selectfont\color{muted}#3\ |\ #4}\par%
  \vspace{0.8pt}%
}

\newenvironment{resumeBullets}{%
  \begin{itemize}[leftmargin=1.15em, itemsep=1.1pt, topsep=0.6pt, parsep=0pt, partopsep=0pt, label=\textbullet]
  \raggedright
  \fontsize{9.9pt}{11.7pt}\selectfont
}{%
  \end{itemize}
  \vspace{0.6pt}
}

\newcommand{\skillRow}[2]{%
  {\raggedright\noindent\hangindent=1.0em\hangafter=1%
  \fontsize{9.9pt}{11.7pt}\selectfont\textbf{#1:}\ #2\par}\vspace{1.2pt}%
}

\newcommand{\summaryBlock}[1]{%
  {\raggedright\fontsize{9.9pt}{11.7pt}\selectfont #1\par}\vspace{1pt}%
}
