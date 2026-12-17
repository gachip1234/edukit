# Lớp mã mỏng đặt trên "nền" (xem Dockerfile.base); dựng chỉ mất vài chục giây.
# Dockerfile (đầy đủ, dựng cả nền) vẫn dùng cho trien_khai.sh.
ARG BASE
FROM ${BASE}
COPY *.py ./
COPY assets/stickers ./assets/stickers
RUN for m in meo cao gau tho; do test -f assets/stickers/$m/chao.png || { echo "THIEU ANH LINH THU $m"; exit 1; }; done
ENV PYTHONUTF8=1
CMD exec uvicorn server:app --host 0.0.0.0 --port ${PORT:-8080}
