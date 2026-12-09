% executive-slate.cls — Left-Aligned Modern Editorial Staff-Engineer ATS Resume (Cross-Platform)
% Uses Calibri (Windows) -> TeX Gyre Heros -> Latin Modern Sans; crisp left accent bar, 100% single-column ATS stream.

\ProvidesClass{executive-slate}[2026/12/09 Left-Aligned Modern Staff-Engineer ATS Resume]
\NeedsTeXFormat{LaTeX2e}
\LoadClass[10pt,letterpaper]{article}

\RequirePackage[english]{babel}
\RequirePackage[left=0.52in,right=0.52in,top=0.38in,bottom=0.38in]{geometry}
\RequirePackage{xcolor}
\RequirePackage{fontspec}
\RequirePackage{titlesec}
\RequirePackage{enumitem}
\RequirePackage[hidelinks]{hyperref}

\definecolor{ink}{HTML}{0F172A}
\definecolor{body}{HTML}{1E293B}
\definecolor{muted}{HTML}{475569}
\definecolor{accent}{HTML}{0F4C81}
\definecolor{accentSoft}{HTML}{E2E8F0}

\IfFontExistsTF{Calibri}{%
  \setmainfont[Color=1E293B,BoldFeatures={Color=0F172A},Ligatures=NoCommon]{Calibri}%
}{%
  \IfFontExistsTF{TeX Gyre Heros}{%
    \setmainfont[Color=1E293B,BoldFeatures={Color=0F172A},Ligatures=NoCommon]{TeX Gyre Heros}%
  }{%
    \setmainfont[Color=1E293B,BoldFeatures={Color=0F172A},Ligatures=NoCommon]{Latin Modern Sans}%
  }%
}

\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}
\raggedbottom

\titleformat{\section}
  {\fontsize{10.5pt}{12.5pt}\selectfont\bfseries\color{accent}}
  {\textcolor{accent}{\rule[0.5pt]{3pt}{8pt}}\hspace{5pt}}
  {0pt}
  {\MakeUppercase}
  [{\vspace{1.2pt}\color{accentSoft}\titlerule[1pt]}]
\titlespacing*{\section}{0pt}{6pt}{3.2pt}

\newcommand{\abt}{\textasciitilde}

\newcommand{\resumeHeader}[3]{%
  \noindent\textcolor{accent}{\rule[-18pt]{3pt}{42pt}}\hspace{8pt}%
  \begin{minipage}[b]{\dimexpr\textwidth-11pt\relax}
    {\fontsize{20pt}{22pt}\selectfont\bfseries\color{ink} #1}\par\vspace{1.5pt}
    {\fontsize{10pt}{12pt}\selectfont\color{accent}\textbf{#2}}\par\vspace{1.5pt}
    {\fontsize{9.8pt}{11.4pt}\selectfont\color{muted} #3}\par
  \end{minipage}
  \par\vspace{3pt}
}

\newcommand{\roleHeading}[4]{%
  \vspace{2.2pt}%
  {\fontsize{10.4pt}{12.2pt}\selectfont\textbf{\color{ink}#1}}%
  \hfill%
  {\fontsize{9.8pt}{12.2pt}\selectfont\color{accent}\textbf{#4}}\par%
  {\fontsize{9.8pt}{11.5pt}\selectfont\textit{\color{muted}#2}}%
  \hfill%
  {\fontsize{9.8pt}{11.5pt}\selectfont\color{muted}#3}\par%
  \vspace{1.2pt}%
}

\newcommand{\projectHeading}[4]{%
  \vspace{2pt}%
  {\fontsize{10.2pt}{12pt}\selectfont\textbf{\color{ink}#1}}%
  {\fontsize{9.8pt}{12pt}\selectfont\color{muted}\ |\ #2}%
  \hfill%
  {\fontsize{9.8pt}{12pt}\selectfont\color{muted}#3\ |\ #4}\par%
  \vspace{1pt}%
}

\newcommand{\eduHeading}[4]{%
  \vspace{1.8pt}%
  {\fontsize{10.1pt}{12pt}\selectfont\textbf{\color{ink}#1}}%
  {\fontsize{9.8pt}{12pt}\selectfont\color{muted}\ |\ \color{body}#2}%
  \hfill%
  {\fontsize{9.8pt}{12pt}\selectfont\color{muted}#3\ |\ #4}\par%
  \vspace{1pt}%
}

\newenvironment{resumeBullets}{%
  \begin{itemize}[leftmargin=1.1em, itemsep=1.1pt, topsep=0.6pt, parsep=0pt, partopsep=0pt, label=\textcolor{accent}{\rule[1.8pt]{3pt}{3pt}}]
  \raggedright
  \fontsize{9.9pt}{11.8pt}\selectfont
}{%
  \end{itemize}
  \vspace{0.6pt}
}

\newcommand{\skillRow}[2]{%
  {\raggedright\noindent\hangindent=1.0em\hangafter=1%
  \fontsize{9.9pt}{11.8pt}\selectfont\textbf{\color{ink}#1:}\ #2\par}\vspace{1.2pt}%
}

\newcommand{\summaryBlock}[1]{%
  {\raggedright\fontsize{9.9pt}{11.8pt}\selectfont #1\par}\vspace{1pt}%
}
