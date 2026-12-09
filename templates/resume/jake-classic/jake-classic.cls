% jake-classic.cls — Classic LaTeX Engineering Resume (Latin Modern Roman — Jake's / FAANG Standard)
% Monochrome small-caps rules, 2-line role headings, Ligatures=NoCommon, 100% single-column ATS stream.

\ProvidesClass{jake-classic}[2026/12/09 Classic LaTeX Engineering ATS Resume]
\NeedsTeXFormat{LaTeX2e}
\LoadClass[10pt,letterpaper]{article}

\RequirePackage[english]{babel}
\RequirePackage[left=0.48in,right=0.48in,top=0.38in,bottom=0.38in]{geometry}
\RequirePackage{xcolor}
\RequirePackage{fontspec}
\RequirePackage{titlesec}
\RequirePackage{enumitem}
\RequirePackage[hidelinks]{hyperref}

\definecolor{ink}{HTML}{000000}
\definecolor{body}{HTML}{111111}
\definecolor{muted}{HTML}{333333}
\definecolor{rulecol}{HTML}{000000}

\setmainfont[Ligatures=NoCommon,Color=111111]{Latin Modern Roman}

\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}
\raggedbottom

\titleformat{\section}
  {\fontsize{11pt}{13pt}\selectfont\scshape\bfseries\color{ink}}
  {}
  {0pt}
  {}
  [{\vspace{1pt}\color{rulecol}\titlerule[0.65pt]}]
\titlespacing*{\section}{0pt}{6pt}{3.2pt}

\newcommand{\abt}{\textasciitilde}

\newcommand{\resumeHeader}[3]{%
  \begin{center}
    {\fontsize{19pt}{21pt}\selectfont\scshape\bfseries\color{ink} #1}\par\vspace{1.8pt}
    {\fontsize{10pt}{11.8pt}\selectfont\color{body} #2}\par\vspace{1.5pt}
    {\fontsize{9.8pt}{11.4pt}\selectfont\color{muted} #3}\par
  \end{center}
  \vspace{-5pt}
}

\newcommand{\roleHeading}[4]{%
  \vspace{2.2pt}%
  {\fontsize{10.3pt}{12.1pt}\selectfont\textbf{\color{ink}#1}}%
  \hfill%
  {\fontsize{9.9pt}{12.1pt}\selectfont\color{body}#3}\par%
  {\fontsize{9.9pt}{11.5pt}\selectfont\textit{\color{muted}#2}}%
  \hfill%
  {\fontsize{9.9pt}{11.5pt}\selectfont\textit{\color{muted}#4}}\par%
  \vspace{1.2pt}%
}

\newcommand{\projectHeading}[4]{%
  \vspace{2pt}%
  {\fontsize{10.1pt}{11.9pt}\selectfont\textbf{\color{ink}#1}}%
  {\fontsize{9.8pt}{11.9pt}\selectfont\ |\ \textit{#2}}%
  \hfill%
  {\fontsize{9.8pt}{11.9pt}\selectfont\color{muted}#3\ |\ #4}\par%
  \vspace{1pt}%
}

\newcommand{\eduHeading}[4]{%
  \vspace{1.8pt}%
  {\fontsize{10.1pt}{11.9pt}\selectfont\textbf{\color{ink}#1}}%
  {\fontsize{9.9pt}{11.9pt}\selectfont\ |\ #2}%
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
