---
title: LaTeX Studio Backend
emoji: 📄
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# LaTeX Studio — Backend Biên Dịch TeX Live

Backend Docker chạy **TeX Live** (`XeLaTeX`, `LuaLaTeX`, `pdfLaTeX`, `latexmk`, `BibTeX`, `Biber`, TikZ và font tiếng Việt đầy đủ) cho web editor **LaTeX Studio**.

## Cách sử dụng
1. Tạo một Space mới trên [Hugging Face Spaces](https://huggingface.co/new-space) chọn **SDK: Docker (Blank)**.
2. Tải lên 2 file trong thư mục `deploy/huggingface/` (`README.md` và `Dockerfile`).
3. Chờ Space chuyển sang trạng thái **Running**, sau đó sao chép URL Space (dạng `https://<ten-ban>-<ten-space>.hf.space`) và dán vào mục **Cài đặt Backend** trên trang Web LaTeX Studio của bạn.
