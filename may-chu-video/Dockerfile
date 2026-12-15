FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential pkg-config libcairo2-dev libpango1.0-dev ffmpeg \
    texlive-latex-base texlive-latex-recommended texlive-latex-extra texlive-lang-other texlive-fonts-recommended \
    cm-super dvisvgm \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py ./
COPY assets/stickers ./assets/stickers
ENV PYTHONUTF8=1
CMD exec uvicorn server:app --host 0.0.0.0 --port ${PORT:-8080}
