# Máy chủ tạo video giải Toán (edukit.io.vn/video/)

Nhận đề bài, soạn lời giải bằng Gemini (Vertex AI), giáo viên duyệt, rồi dựng video Full HD bằng Manim.
Chỉ email được quản trị viên cấp quyền mới dùng được. Mỗi người 5 video và 15 lần soạn mỗi ngày (giờ Việt Nam);
việc bị lỗi được trả lại lượt; quản trị viên không giới hạn.

Làm lần lượt 5 bước dưới đây, một lần duy nhất. Dự án Google Cloud: `edukit-server-516915`.

## Bước 1. Màn hình đồng ý OAuth

1. Mở https://console.cloud.google.com/auth/overview?project=edukit-server-516915 , đăng nhập tài khoản chủ dự án.
2. Nếu thấy nút **Get started**: tên ứng dụng `EduKit`, email hỗ trợ, đối tượng **External**, email liên hệ.
3. Vào mục **Audience** và bấm **Publish app**. Trạng thái phải là **In production**.
   Để "Testing" thì quyền Drive hết hạn sau 7 ngày.

## Bước 2. Tạo hai OAuth client

Mở https://console.cloud.google.com/auth/clients?project=edukit-server-516915 và bấm **Create client** hai lần:

| | Client 1 (đăng nhập trên web) | Client 2 (lưu vào Drive) |
|---|---|---|
| Application type | **Web application** | **Desktop app** |
| Name | EduKit web | EduKit Drive |
| Authorized JavaScript origins | `https://edukit.io.vn` | không có mục này |
| Cần ghi lại | Client ID | Client ID **và** Client secret |

Client secret chỉ hiện lúc vừa tạo, hãy sao chép ngay. Đừng gửi cho ai và đừng đưa lên GitHub.

## Bước 3. Cấp quyền Drive (trong Cloud Shell)

Mở https://shell.cloud.google.com rồi chạy:

```bash
git clone https://github.com/gachip1234/edukit
cd edukit/may-chu-video
python3 lay_quyen_drive.py
```

Dán Client ID và secret của **client 2**. Mở liên kết hiện ra, chọn tài khoản Drive 5TB, bấm **Cho phép**.
Trình duyệt sau đó báo không vào được `localhost`: đúng như vậy. Sao chép cả địa chỉ trên thanh địa chỉ,
dán lại vào Cloud Shell. Trong Drive sẽ có thư mục **EduKit Video**.

## Bước 4. Đưa máy chủ lên

```bash
bash trien_khai.sh
```

- Dán Client ID của **client 1**; Enter để nhận email đang đăng nhập làm quản trị.
- Nếu hỏi tạo Artifact Registry repository thì gõ `Y`.
- Lần đầu mất khoảng 15 phút. Cuối cùng in ra `Máy chủ đã chạy: https://...run.app`, sao chép địa chỉ đó.

## Bước 5. Nối trang web với máy chủ

1. https://github.com/gachip1234/edukit/settings/variables/actions > **New repository variable**.
2. Name: `VITE_VIDEO_API`, Value: địa chỉ ở bước 4 (không có dấu `/` ở cuối).
3. https://github.com/gachip1234/edukit/actions/workflows/deploy.yml > **Run workflow**, đợi dấu xanh.
4. Mở https://edukit.io.vn/video/ , đăng nhập email quản trị, nhập email giáo viên ở ô "Giáo viên được cấp quyền".

## Cập nhật tự động khi push (nên dùng)

Chạy MỘT LẦN trong Cloud Shell (cần đã chạy `trien_khai.sh`):

```bash
cd ~/edukit && git pull && bash may-chu-video/cai_tu_dong.sh
```

Script dựng "nền" nặng một lần (khoảng 10 phút), rồi tạo trình kích hoạt: từ đó mỗi lần push thay đổi trong
`may-chu-video/` lên `main`, Google tự dựng (1 đến 2 phút) và đổi hình ảnh của dịch vụ `edukit-video`.
Nếu script báo chưa nối được GitHub, mở đường link nó in ra, kết nối kho `gachip1234/edukit` rồi chạy lại.
Xem tiến độ ở Cloud Build > Lịch sử. Cài đặt (biến môi trường, ổ lưu trữ, CPU/RAM) vẫn do `trien_khai.sh` quản lý;
đổi các cài đặt đó thì chạy lại `trien_khai.sh`.

## Cập nhật bằng tay


```bash
cd ~/edukit && git pull && cd may-chu-video && bash trien_khai.sh
```

## Lưu trữ và chi phí

- Bản lâu dài nằm trong thư mục Drive **EduKit Video**; giáo viên được chia sẻ quyền xem đúng video của mình.
- Máy chủ cũng giữ một bản trong kho `edukit-server-516915-video` để tải trực tiếp. Kho này **chưa tự xóa**.
  Muốn dọn video trên kho sau 30 ngày (bản trên Drive vẫn còn):

  ```bash
  echo '{"rule":[{"action":{"type":"Delete"},"condition":{"age":30,"matchesSuffix":["video.mp4"]}}]}' > ~/xoa.json
  gcloud storage buckets update gs://edukit-server-516915-video --lifecycle-file=$HOME/xoa.json
  ```

- Full HD dựng lâu (trên máy thử hơn 10 phút một video) và dựng lần lượt từng video. Muốn nhanh và rẻ hơn:
  `VIDEO_QUALITY=qm bash trien_khai.sh` (720p).
- Nên đặt cảnh báo ngân sách cho dự án.
- Chưa vẽ được đồ thị hàm số, đường tròn và cung.
