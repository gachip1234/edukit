# Máy chủ tạo video giải Toán (edukit.io.vn/video/)

Nhận đề bài, soạn lời giải bằng Gemini (Vertex AI), giáo viên duyệt, rồi dựng video bằng Manim.
Chỉ email được quản trị viên cấp quyền mới dùng được. Mỗi người 5 video và 15 lần soạn mỗi ngày (giờ Việt Nam);
việc bị lỗi được trả lại lượt; quản trị viên không giới hạn.

## 1. Tạo OAuth Client ID (làm một lần)

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials?project=edukit-server-516915) >
   APIs & Services > OAuth consent screen: chọn External, điền tên ứng dụng và email hỗ trợ, rồi **Publish**.
2. Credentials > Create credentials > OAuth client ID > **Web application**.
3. Authorized JavaScript origins: `https://edukit.io.vn` (thêm `http://localhost:5173` nếu muốn thử trên máy).
4. Sao chép Client ID.

## 2. Đưa máy chủ lên (Cloud Shell)

```bash
git clone https://github.com/gachip1234/edukit && cd edukit/may-chu-video
bash trien_khai.sh
```

Lần đầu mất khoảng 15 phút (cài LaTeX). Cập nhật sau này: `git pull` rồi chạy lại lệnh trên.

## 3. Nối trang web với máy chủ

GitHub > edukit > Settings > Secrets and variables > Actions > **Variables** > New variable:
`VITE_VIDEO_API` = địa chỉ máy chủ in ra ở bước 2. Sau đó tab Actions > Deploy to GitHub Pages > Run workflow.

Mở https://edukit.io.vn/video/ , đăng nhập bằng email quản trị, nhập email giáo viên ở ô "Giáo viên được cấp quyền".

## Lưu ý

- Video và kịch bản nằm trong kho Cloud Storage `edukit-server-516915-video`, không công khai, **chưa tự xóa**.
  Muốn tự xóa video sau 14 ngày:

  ```bash
  echo '{"rule":[{"action":{"type":"Delete"},"condition":{"age":14,"matchesSuffix":[".mp4"]}}]}' > xoa.json
  gcloud storage buckets update gs://edukit-server-516915-video --lifecycle-file=xoa.json
  ```

- Mặc định dựng 720p cho nhanh và rẻ. Muốn Full HD: `VIDEO_QUALITY=qh bash trien_khai.sh`.
- `--min-instances 0`: nếu giáo viên đóng trang khi video đang dựng lâu, máy chủ có thể ngủ giữa chừng; bài đó báo
  lỗi và được trả lại lượt. Đổi thành 1 thì chắc hơn nhưng trả tiền máy suốt ngày đêm.
- Nên đặt cảnh báo ngân sách cho dự án.
- Chưa vẽ được đồ thị hàm số, đường tròn và cung.
