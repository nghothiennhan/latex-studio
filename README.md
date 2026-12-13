# LaTeX Studio — Web IDE Biên Dịch LaTeX Nhiều File

Ứng dụng web soạn thảo và biên dịch **LaTeX nhiều file** (mô hình Overleaf mini) kết hợp **2 chế độ biên dịch miễn phí**:
- **Frontend (`frontend/`)**: Web IDE trên **GitHub Pages** → https://nghothiennhan.github.io/latex-studio/
- **Chế độ 1 (Mặc định — Nhanh, không cần đăng nhập):** Backend Docker TeX Live miễn phí trên **Render (Singapore)** → `https://latex-studio-backend-vkuv.onrender.com`
- **Chế độ 2 (Dự phòng — 16 GB RAM, 4 vCPU):** Biên dịch trực tiếp bằng **GitHub Actions** (`remote-compile.yml`) ngay trên repo GitHub cho các luận văn/tài liệu cực nặng, TikZ phức tạp hoặc LuaLaTeX.

---

## Tính năng nổi bật

- **Quản lý dự án nhiều file & thư mục lồng nhau**: Tạo/sửa/xóa file và thư mục, đổi tên đường dẫn, chọn file gốc biên dịch (`main.tex`), kéo thả nhiều file (`.tex`, `.sty`, `.cls`, `.bib`, hình ảnh `.png`/`.jpg`/`.svg`) hoặc nhập/xuất toàn bộ dự án dạng **`.zip`**.
- **Lưu trữ tự động trên trình duyệt (IndexedDB)**: Hỗ trợ lưu nhiều dự án cùng hình ảnh/tệp nhị phân dung lượng lớn.
- **3 bộ mẫu nhiều file tiếng Việt tích hợp sẵn**:
  1. Báo cáo / Luận văn Tiếng Việt (`XeLaTeX` + `styles/preamble.tex` + `chapters/*.tex` + `references.bib` + TikZ).
  2. Đề thi & Lời giải Toán (`XeLaTeX` + gói tùy biến `styles/exam.sty`).
  3. Bài báo khoa học chuẩn `pdfLaTeX`.
- **Trình soạn thảo CodeMirror 6 + Xem PDF PDF.js**: Tô sáng cú pháp LaTeX, phím tắt `Ctrl + Enter` / `Ctrl + S` biên dịch nhanh, thanh snippet, Sáng/Tối, bấm vào lỗi trong **Lỗi & Nhật ký** sẽ mở đúng tệp con và nhảy thẳng tới dòng lỗi.
- **Bảo mật biên dịch nhiều lớp**:
  - Khóa cứng `shell_escape = f`, `openin_any = p`, `openout_any = p` qua `backend/security/texmf.cnf` và `-norc -no-shell-escape`.
  - Chặn path traversal (`../`), zip-slip, symbolic link và file cấu hình nguy hiểm (`.latexmkrc`, `texmf.cnf`).
  - Giới hạn số file, dung lượng tải lên, thời gian biên dịch, hàng đợi đồng thời và chạy bằng user non-root (`UID 1000`).

---

## Kiến trúc hệ thống (Song song 2 chế độ)

```
┌───────────────────────────────────────────────────────────┐
│  Frontend (GitHub Pages - React + Vite + CodeMirror + PDF)│
└──────────────┬─────────────────────────────┬──────────────┘
               │ (1) Mặc định (Nhanh)        │ (2) Dự phòng (16 GB RAM)
               ▼                             ▼
┌─────────────────────────────┐ ┌──────────────────────────────┐
│ Render Free Docker Backend  │ │ GitHub Actions Cloud Runner  │
│ (Singapore • 512 MB RAM)    │ │ (4 vCPU • 16 GB RAM • Free)  │
│ ghcr.io/.../backend:latest  │ │ .github/workflows/           │
│ XeLaTeX / LuaLaTeX / pdfTeX │ │ remote-compile.yml           │
└─────────────────────────────┘ └──────────────────────────────┘
```

---

## Chuyển đổi giữa 2 chế độ biên dịch

1. **Chế độ mặc định (Render Free — Không cần cấu hình thêm):**
   - Mở https://nghothiennhan.github.io/latex-studio/ → bấm **Biên dịch** (`Ctrl + Enter`).
   - *Lưu ý:* Render Free sẽ tự ngủ sau 15 phút không sử dụng; lần bấm đầu tiên có thể mất ~30–50 giây để đánh thức server, các lần tiếp theo chỉ mất vài giây.
2. **Chế độ dự phòng GitHub Actions (16 GB RAM — cho tài liệu lớn / LuaLaTeX):**
   - Mở **Cài đặt Backend** trên trang web → chọn **GitHub Actions Cloud (16 GB RAM)**.
   - Tạo 1 [Fine-grained Personal Access Token](https://github.com/settings/personal-access-tokens/new) chọn riêng repo `nghothiennhan/latex-studio`, cấp quyền **Actions: Read and write** và **Contents: Read and write**, rồi dán vào ô Token (chỉ lưu cục bộ trong trình duyệt của bạn).

---

## Tự chạy bằng Docker cục bộ / VPS

```bash
git clone https://github.com/nghothiennhan/latex-studio.git
cd latex-studio
docker compose up -d --build
```
Backend sẽ chạy tại `http://localhost:7860` (`GET /api/health`, `POST /api/compile`).
