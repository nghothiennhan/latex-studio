FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
ENV PORT=7860
ENV NODE_ENV=production

# Install TeX Live (XeLaTeX, LuaLaTeX, pdfLaTeX, latexmk, BibTeX/Biber, Vietnamese, TikZ, Science)
# plus complete Vietnamese Unicode system fonts
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    fontconfig \
    fonts-dejavu \
    fonts-liberation \
    fonts-noto-core \
    fonts-texgyre \
    latexmk \
    biber \
    texlive-latex-base \
    texlive-latex-recommended \
    texlive-latex-extra \
    texlive-xetex \
    texlive-luatex \
    texlive-lang-other \
    texlive-pictures \
    texlive-science \
    texlive-bibtex-extra \
    texlive-fonts-recommended \
    texlive-fonts-extra \
    && fc-cache -fv \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev && npm cache clean --force

COPY security ./security
COPY src ./src

# Run as non-root UID 1000 (compatible with Hugging Face Spaces) and pre-warm LuaTeX font cache
RUN chown -R node:node /app
USER node
RUN luaotfload-tool --update || true

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 7860) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
