import { Engine, Project, ProjectFile } from '../types/project';

export interface ProjectTemplate {
  id: string;
  title: string;
  subtitle: string;
  engine: Engine;
  mainFile: string;
  fileCount: number;
  buildFiles: () => ProjectFile[];
}

function makeFiles(entries: Array<[string, string]>): ProjectFile[] {
  const now = Date.now();
  return entries.map(([path, content]) => ({
    path,
    content,
    encoding: 'utf8',
    updatedAt: now,
  }));
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'vietnamese-report',
    title: 'Báo cáo / Luận văn Tiếng Việt (Nhiều file)',
    subtitle: 'XeLaTeX • Tách thư mục styles/, chapters/, references.bib, tcolorbox & đồ họa TikZ',
    engine: 'xelatex',
    mainFile: 'main.tex',
    fileCount: 5,
    buildFiles: () =>
      makeFiles([
        [
          'main.tex',
          `\\documentclass[12pt,a4paper]{article}

\\input{styles/preamble.tex}

\\title{\\textbf{Báo cáo Nghiên cứu Mẫu Nhiều File}\\\\[4pt]\\large Soạn thảo \\& biên dịch trên LaTeX Studio}
\\author{Nhóm tác giả LaTeX Studio}
\\date{\\today}

\\begin{document}
\\maketitle
\\tableofcontents
\\vspace{1em}

\\input{chapters/01_gioi_thieu.tex}
\\input{chapters/02_noi_dung.tex}

\\bibliographystyle{plain}
\\bibliography{references}
\\end{document}
`,
        ],
        [
          'styles/preamble.tex',
          `\\usepackage{fontspec}
\\setmainfont{Noto Serif}
\\setsansfont{Noto Sans}
\\setmonofont{DejaVu Sans Mono}

\\usepackage[margin=2.5cm]{geometry}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage{xcolor}
\\usepackage{tikz}
\\usepackage[most]{tcolorbox}
\\usepackage{hyperref}

\\hypersetup{
  colorlinks=true,
  linkcolor=teal!70!black,
  citecolor=blue!70!black,
  urlcolor=teal!70!black
}

\\renewcommand{\\contentsname}{Mục lục}
\\renewcommand{\\refname}{Tài liệu tham khảo}
\\renewcommand{\\figurename}{Hình}
\\renewcommand{\\tablename}{Bảng}

\\newtcolorbox{dinhly}[1][]{
  colback=teal!5!white,
  colframe=teal!65!black,
  fonttitle=\\bfseries,
  title=#1
}
`,
        ],
        [
          'chapters/01_gioi_thieu.tex',
          `\\section{Giới thiệu cấu trúc nhiều file}

Tài liệu này được tổ chức thành nhiều thư mục và tệp con riêng biệt, giúp dễ quản lý khi làm luận văn, báo cáo hoặc giáo trình dài:
\\begin{itemize}
  \\item \\texttt{main.tex}: Tệp gốc điều phối toàn bộ bố cục tài liệu.
  \\item \\texttt{styles/preamble.tex}: Khai báo font tiếng Việt, gói lệnh và hộp định lý.
  \\item \\texttt{chapters/*.tex}: Nội dung từng chương tách riêng qua lệnh \\verb|\\input{...}|.
  \\item \\texttt{references.bib}: Danh mục tài liệu tham khảo chuẩn BibTeX~\\cite{knuth1984,lamport1994}.
\\end{itemize}

Nhấn \\textbf{Ctrl + Enter} bất kỳ lúc nào để biên dịch toàn bộ dự án bằng \\textbf{XeLaTeX}.
`,
        ],
        [
          'chapters/02_noi_dung.tex',
          `\\section{Toán học, bảng biểu và đồ họa TikZ}

\\begin{dinhly}[Định lý tích phân Gauss]
Với miền đóng $\\Omega \\subset \\mathbb{R}^3$ có biên trơn từng khúc $\\partial \\Omega$ và trường vector khả vi liên tục $\\mathbf{F}$:
\\[
  \\iiint_{\\Omega} (\\nabla \\cdot \\mathbf{F})\\,\\mathrm{d}V = \\iint_{\\partial \\Omega} (\\mathbf{F} \\cdot \\mathbf{n})\\,\\mathrm{d}S.
\\]
\\end{dinhly}

\\subsection{Bảng so sánh trình biên dịch}

\\begin{table}[h]
\\centering
\\caption{Các trình biên dịch được hỗ trợ trên LaTeX Studio}
\\begin{tabular}{lll}
\\toprule
\\textbf{Trình biên dịch} & \\textbf{Tiếng Việt Unicode} & \\textbf{Khuyên dùng cho} \\\\
\\midrule
XeLaTeX & Font hệ thống (\\texttt{fontspec}) & Luận văn, báo cáo, đề thi tiếng Việt \\\\
LuaLaTeX & Font hệ thống + Lua script & Đồ họa TikZ nâng cao, tài liệu lớn \\\\
pdfLaTeX & Qua gói \\texttt{vietnam}/\\texttt{utf8} & Bài báo khoa học quốc tế, arXiv \\\\
\\bottomrule
\\end{tabular}
\\end{table}

\\subsection{Minh họa đồ thị bằng TikZ}

\\begin{figure}[h]
\\centering
\\begin{tikzpicture}[scale=1.1]
  \\draw[->, thick, gray] (-0.4,0) -- (4.8,0) node[right, black] {$x$};
  \\draw[->, thick, gray] (0,-0.4) -- (0,2.8) node[above, black] {$y$};
  \\draw[domain=0.2:4.2, smooth, variable=\\x, teal!75!black, very thick]
    plot ({\\x}, {1.1*sin(deg(\\x*1.1)) + 1.3});
  \\fill[teal!75!black] (1.43, 2.4) circle (2pt) node[above right] {Điểm cực đại};
\\end{tikzpicture}
\\caption{Đồ thị hàm số vẽ trực tiếp bằng gói \\texttt{tikz}.}
\\end{figure}
`,
        ],
        [
          'references.bib',
          `@book{knuth1984,
  author    = {Donald E. Knuth},
  title     = {The {\\TeX}book},
  publisher = {Addison-Wesley},
  year      = {1984}
}

@book{lamport1994,
  author    = {Leslie Lamport},
  title     = {{\\LaTeX}: A Document Preparation System},
  edition   = {2nd},
  publisher = {Addison-Wesley},
  year      = {1994}
}
`,
        ],
      ]),
  },
  {
    id: 'vietnamese-math-exam',
    title: 'Đề thi & Lời giải Toán (Custom .sty)',
    subtitle: 'XeLaTeX • Gói tùy biến styles/exam.sty + tách riêng phần Trắc nghiệm & Tự luận',
    engine: 'xelatex',
    mainFile: 'main.tex',
    fileCount: 4,
    buildFiles: () =>
      makeFiles([
        [
          'main.tex',
          `\\documentclass[12pt,a4paper]{article}
\\usepackage{styles/exam}

\\begin{document}

\\tieudede{ĐỀ KIỂM TRA GIỮA KỲ MÔN TOÁN}{Thời gian làm bài: 90 phút (không kể thời gian phát đề)}

\\input{sections/phan1_trac_nghiem.tex}
\\input{sections/phan2_tu_luan.tex}

\\end{document}
`,
        ],
        [
          'styles/exam.sty',
          `\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{styles/exam}[2026/01/01 Goi dinh dang de thi Toan]

\\RequirePackage{fontspec}
\\setmainfont{Noto Serif}
\\setsansfont{Noto Sans}

\\RequirePackage[top=2cm,bottom=2cm,left=2cm,right=2cm]{geometry}
\\RequirePackage{amsmath,amssymb}
\\RequirePackage{xcolor}
\\RequirePackage{enumitem}
\\RequirePackage[most]{tcolorbox}
\\RequirePackage{tikz}

\\newcommand{\\R}{\\mathbb{R}}
\\newcommand{\\N}{\\mathbb{N}}

\\newcounter{cauhoi}
\\newcommand{\\cau}{%
  \\stepcounter{cauhoi}%
  \\par\\medskip\\noindent\\textbf{\\color{teal!70!black}Câu \\thecauhoi. }%
}

\\newtcolorbox{loigiai}{
  colback=gray!6,
  colframe=teal!50!black,
  leftrule=3pt,
  rightrule=0pt,
  toprule=0pt,
  bottomrule=0pt,
  arc=0pt,
  title=\\textbf{Hướng dẫn giải}
}

\\newcommand{\\tieudede}[2]{%
  \\begin{center}
    {\\Large\\bfseries #1}\\\\[4pt]
    {\\itshape #2}
  \\end{center}
  \\noindent\\rule{\\textwidth}{0.8pt}
  \\vspace{0.6em}
}
`,
        ],
        [
          'sections/phan1_trac_nghiem.tex',
          `\\subsection*{PHẦN I. TRẮC NGHIỆM KHÁCH QUAN}

\\cau Cho hàm số $f(x) = x^3 - 3x + 2$ trên $\\R$. Giá trị cực đại của hàm số bằng:
\\begin{enumerate}[label=\\textbf{\\Alph*.}, leftmargin=1.8em]
  \\item $0$
  \\item $2$
  \\item $4$
  \\item $-1$
\\end{enumerate}

\\begin{loigiai}
Ta có $f'(x) = 3x^2 - 3 = 0 \\iff x = \\pm 1$. Vì $f''(-1) = -6 < 0$ nên hàm số đạt cực đại tại $x = -1$ với giá trị $f(-1) = 4$. Chọn \\textbf{C}.
\\end{loigiai}

\\cau Tích phân $I = \\displaystyle\\int_0^{\\pi/2} \\sin x\\,\\mathrm{d}x$ có giá trị bằng:
\\begin{enumerate}[label=\\textbf{\\Alph*.}, leftmargin=1.8em]
  \\item $0$
  \\item $1$
  \\item $\\frac{\\pi}{2}$
  \\item $2$
\\end{enumerate}
`,
        ],
        [
          'sections/phan2_tu_luan.tex',
          `\\subsection*{PHẦN II. TỰ LUẬN}

\\cau Giải phương trình trên tập số thực $\\R$:
\\[
  \\log_2(x^2 - 3x + 2) = 1.
\\]

\\begin{loigiai}
Điều kiện xác định: $x^2 - 3x + 2 > 0 \\iff x < 1$ hoặc $x > 2$.\\\\
Phương trình tương đương:
\\[
  x^2 - 3x + 2 = 2^1 \\iff x^2 - 3x = 0 \\iff x = 0 \\text{ hoặc } x = 3.
\\]
Cả hai nghiệm đều thỏa mãn điều kiện xác định. Vậy tập nghiệm là $S = \\{0; 3\\}$.
\\end{loigiai}
`,
        ],
      ]),
  },
  {
    id: 'pdflatex-paper',
    title: 'Bài báo khoa học chuẩn pdfLaTeX',
    subtitle: 'pdfLaTeX • Cấu trúc chuẩn arXiv / IEEE nhiều section + BibTeX',
    engine: 'pdflatex',
    mainFile: 'main.tex',
    fileCount: 4,
    buildFiles: () =>
      makeFiles([
        [
          'main.tex',
          `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[margin=2.4cm]{geometry}
\\usepackage{amsmath,amssymb}
\\usepackage{hyperref}

\\title{\\textbf{Multi-File Scientific Paper Template}}
\\author{LaTeX Studio Authors}
\\date{\\today}

\\begin{document}
\\maketitle

\\input{sections/abstract.tex}
\\input{sections/method.tex}

\\bibliographystyle{plain}
\\bibliography{references}
\\end{document}
`,
        ],
        [
          'sections/abstract.tex',
          `\\begin{abstract}
This template demonstrates a clean multi-file \\texttt{pdfLaTeX} project compiled automatically with \\texttt{latexmk} and BibTeX~\\cite{shannon1948}.
\\end{abstract}
`,
        ],
        [
          'sections/method.tex',
          `\\section{Methodology}
Given an observation space $\\mathcal{X}$, the Shannon entropy of a discrete random variable $X$ is defined as:
\\begin{equation}
  H(X) = -\\sum_{x \\in \\mathcal{X}} p(x) \\log_2 p(x).
\\end{equation}
`,
        ],
        [
          'references.bib',
          `@article{shannon1948,
  author  = {Claude E. Shannon},
  title   = {A Mathematical Theory of Communication},
  journal = {Bell System Technical Journal},
  volume  = {27},
  pages   = {379--423},
  year    = {1948}
}
`,
        ],
      ]),
  },
];

export function createProjectFromTemplate(template: ProjectTemplate, customName?: string): Project {
  const now = Date.now();
  return {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: customName?.trim() || template.title,
    mainFile: template.mainFile,
    engine: template.engine,
    files: template.buildFiles(),
    updatedAt: now,
  };
}
