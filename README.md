# LaTeX Studio — Web IDE Biên Dịch LaTeX Nhiều File

Ứng dụng web soạn thảo và biên dịch **LaTeX nhiều file** (mô hình giống Overleaf mini):
- **Frontend (`frontend/`)**: Web IDE lưu trữ miễn phí trên **GitHub Pages** (`https://nghothiennhan.github.io/latex-studio/`).
- **Backend (`backend/`)**: Máy chủ **Docker + TeX Live** biên dịch tức thì hỗ trợ **XeLaTeX**, **LuaLaTeX**, **pdfLaTeX**, `latexmk`, **BibTeX/Biber**, **TikZ**, `tcolorbox`, và đầy đủ **font tiếng Việt** (`Noto Serif`, `Noto Sans`, `DejaVu`, `TeX Gyre`).

---

## Tính năng nổi bật

- **Quản lý dự án nhiều file & thư mục lồng nhau**: Tạo/sửa/xóa file và thư mục, đổi tên đường dẫn, chọn file gốc biên dịch (`main.tex`), kéo thả nhiều file (`.tex`, `.sty`, `.cls`, `.bib`, hình ảnh `.png`/`.jpg`/`.svg`) hoặc nhập/xuất toàn bộ dự án dạng **`.zip`**.
- **Lưu trữ tự động trên trình duyệt (IndexedDB)**: Hỗ trợ lưu nhiều dự án cùng tệp nhị phân/hình ảnh dung lượng lớn.
- **Bộ mẫu nhiều file tiếng Việt tích hợp sẵn**:
  1. Báo cáo / Luận văn Tiếng Việt (`XeLaTeX` + `styles/preamble.tex` + `chapters/*.tex` + `references.bib` + TikZ).
  2. Đề thi & Lời giải Toán (`XeLaTeX` + gói tùy biến `styles/exam.sty`).
  3. Bài báo khoa học chuẩn `pdfLaTeX`.
- **Trình soạn thảo CodeMirror 6 + Xem PDF PDF.js**: Tô sáng cú pháp LaTeX, phím tắt `Ctrl + Enter` / `Ctrl + S` biên dịch nhanh, thanh chèn snippet, chế độ Sáng/Tối, bấm vào dòng lỗi trong **Lỗi & Nhật ký** sẽ tự động mở đúng tệp con và nhảy tới dòng bị lỗi.
- **Bảo mật biên dịch nhiều lớp**:
  - Khóa cứng `shell_escape = f`, `openin_any = p`, `openout_any = p` qua `backend/security/texmf.cnf` và cờ `-norc -no-shell-escape`.
  - Chặn path traversal (`../`), zip-slip, symbolic link và các file cấu hình nguy hiểm (`.latexmkrc`, `texmf.cnf`).
  - Giới hạn số lượng file, dung lượng tải lên, thời gian biên dịch, hàng đợi đồng thời và chạy bằng user không có quyền root (`UID 1000`).

---

## Kiến trúc hệ thống

```
┌──────────────────────────────────────────────┐
│  Frontend (GitHub Pages - React + Vite)      │
│  FileTree • CodeMirror 6 • PDF.js • JSZip    │
└──────────────────────┬───────────────────────┘
                       │ POST /api/compile (JSON / .zip)
                       ▼
┌──────────────────────────────────────────────┐
│  Backend (Docker + Node.js + TeX Live)       │
│  latexmk (XeLaTeX / LuaLaTeX / pdfLaTeX)     │
│  Sandbox /tmp • no-shell-escape • Log Parser │
└──────────────────────────────────────────────┘
```

---

## Triển khai Backend Docker miễn phí (Khuyên dùng Hugging Face Spaces)

GitHub Actions sẽ tự động kiểm thử E2E và xuất bản Docker image lên GitHub Container Registry tại:
`ghcr.io/nghothiennhan/latex-studio-backend:latest`

*(Lưu ý: vào trang **Packages** trên GitHub của bạn để đảm bảo package `latex-studio-backend` ở chế độ **Public** nếu muốn Hugging Face Spaces kéo trực tiếp không cần mật khẩu).*

### Cách 1: Hugging Face Spaces (Miễn phí 16 GB RAM, 2 vCPU)
1. Truy cập https://huggingface.co/new-space → chọn **Space SDK: Docker (Blank)** → gói **CPU Basic (Free)**.
2. Tải lên 2 file trong thư mục [`deploy/huggingface/`](./deploy/huggingface/): `README.md` và `Dockerfile`.
3. Chờ Space báo **Running**, copy URL dạng `https://<ten-ban>-<ten-space>.hf.space`.
4. Dán URL đó vào nút **Cài đặt Backend** trên web LaTeX Studio (hoặc thêm vào **Settings → Secrets and variables → Actions → Variables** của repo với tên `BACKEND_API_URL` để trang GitHub Pages tự động kết nối cho mọi người dùng!).

### Cách 2: Chạy bằng Docker trên máy cá nhân hoặc VPS
```bash
git clone https://github.com/nghothiennhan/latex-studio.git
cd latex-studio
docker compose up -d --build
```
Backend sẽ chạy tại `http://localhost:7860` (kiểm tra tại `http://localhost:7860/api/health`).

---

## Phát triển cục bộ (Development)

```bash
# Chạy Frontend
cd frontend
npm install
npm run dev

# Chạy Backend (và unit tests)
cd ../backend
npm install
npm test
npm start
```

## API Backend

| Endpoint | Phương thức | Mô tả |
| --- | --- | --- |
| `/api/health` | `GET` | Kiểm tra trạng thái máy chủ, danh sách engine (`xelatex`, `lualatex`, `pdflatex`) và giới hạn |
| `/api/compile` | `POST` (`application/json`) | Nhận `{ mainFile, engine, files: [{ path, content, encoding }] }` → trả JSON chứa `pdfBase64`, `errors`, `warnings`, `rawLog` |
| `/api/compile` | `POST` (`multipart/form-data`) | Nhận file `.zip` (`archive`), `mainFile`, `engine` (thêm `?format=pdf` để nhận trực tiếp file PDF nhị phân) |
