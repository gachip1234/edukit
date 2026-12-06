# Máy chủ phụ trợ EduKit (vẽ hình bằng Manim)

Dịch vụ nhỏ chạy trên Google Cloud Run. Trang web vẫn là web tĩnh; máy chủ này chỉ nhận mô tả hình
(JSON) và trả về ảnh PNG nền trắng nét đen dùng cho đề kiểm tra.

- `POST /ve-hinh`  `{"spec": {...}}` → `image/png` (xem định dạng `spec` ở đầu `app/render.py`)
- `GET /ping`

Bảo vệ: chỉ cho phép origin `https://edukit.io.vn` (và `localhost` để thử), giới hạn 10 lượt/phút/IP,
chạy mỗi hình trong tiến trình riêng, hết 50 giây thì hủy. Biểu thức hàm số được lọc, không chạy mã tùy ý.

## Triển khai (Cloud Shell, dự án `edukit-server-516915`)

```bash
gcloud config set project edukit-server-516915
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

git clone <repo EduKit> && cd edukit/server   # hoặc tải thư mục server/ lên Cloud Shell

gcloud run deploy edukit-server \
  --source . \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --memory 2Gi --cpu 1 \
  --concurrency 2 \
  --max-instances 2 \
  --timeout 60 \
  --set-env-vars ALLOWED_ORIGINS=https://edukit.io.vn
```

`--max-instances 2` giới hạn chi phí tối đa. Lần build đầu mất khoảng 10–15 phút (cài LaTeX).

## Thử

```bash
URL=$(gcloud run services describe edukit-server --region asia-southeast1 --format 'value(status.url)')
curl $URL/ping
curl -s -X POST $URL/ve-hinh -H 'content-type: application/json' \
  -d '{"spec":{"points":{"A":[0,3],"B":[-2,0],"C":[4,0],"H":[0,0]},"polygons":[["A","B","C"]],"segments":[["A","H","dashed"]],"right_angles":[["A","H","B"]]}}' \
  -o tam-giac.png
```

## Chạy cục bộ

Cần cài cairo, pango, ffmpeg và LaTeX; dễ nhất là dùng Docker:

```bash
docker build -t edukit-server . && docker run -p 8080:8080 -e ALLOWED_ORIGINS=http://localhost:5173 edukit-server
```

## Chi phí

Cloud Run chỉ tính tiền khi có yêu cầu. Nên đặt cảnh báo ngân sách (đã có `edukit-moi-thang`).
Nếu sau này muốn bỏ độ trễ khởi động nguội, thêm `--min-instances 1` (tốn thêm vài đô mỗi tháng).
