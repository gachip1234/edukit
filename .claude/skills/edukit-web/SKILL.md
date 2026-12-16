---
name: edukit-web
description: Dùng khi cần sửa trang edukit.io.vn, thêm công cụ mới, hoặc sửa/nâng cấp công cụ tạo video giải toán (trang /video/ + máy chủ Cloud Run). Có sơ đồ mã, cách chạy thử, cách triển khai, các lỗi đã gặp và việc còn dở.
---

# edukit.io.vn – sổ tay sửa trang và công cụ video

Người dùng là giáo viên Toán, nói tiếng Việt: luôn trả lời tiếng Việt, gọi "bạn". Khi bấm thao tác trên tài khoản Google/GitHub của họ chỉ làm sau khi họ nói rõ ("bấm giúp mình").

## 1. Bản đồ mã
Repo GitHub: gachip1234/edukit, nhánh `main` tự deploy GitHub Pages (`.github/workflows/deploy.yml`). Bản làm việc: worktree `E:\TASK-AI\edukit-web`. `E:\edukit` là thư mục riêng của người dùng (đã pull, nháp cũ ở nhánh `sao-luu-truoc-khi-pull`).

- `src/tools/registry.ts`: danh sách môn (SUBJECTS) và công cụ (TOOLS). **Thêm công cụ mới = thêm một mục ở đây** + một thành phần trong `src/tools/<môn>/`. Router (`src/app/router.ts`) dùng `#/môn/công-cụ`, không cần cấu hình máy chủ.
- `src/app/`: HomePage, SubjectPage, Root, router. `src/components/`: bộ công cụ hình học (canvas Konva, HeaderBar).
- `src/video/` + `video/index.html`: trang thứ hai `/video/` (entry Vite thứ hai trong `vite.config.ts`, `build.rolldownOptions.input`). Gồm `VideoTool.tsx` (giao diện chính, 2 cột, đề nhiều bài, hạn mức), `Review.tsx` (duyệt lời giải), `ui.tsx` (class dùng chung), `problems.ts` (tách đề theo "Bài/Câu n"), `api.ts` (gọi máy chủ).
- Nút/thẻ vào công cụ video chỉ hiện khi build có biến `VITE_VIDEO_API` (hoặc đang DEV). Biến này là *GitHub repo variable* (Settings → Secrets and variables → Actions → Variables), giá trị hiện tại: `https://edukit-video-hrpoohflna-as.a.run.app`. Đổi biến thì phải chạy lại workflow "Deploy to GitHub Pages".
- `public/quyen-rieng-tu.html`: trang chính sách quyền riêng tư (Google OAuth cần).
- `may-chu-video/`: máy chủ Python (FastAPI) – xem mục 3.

Quy ước: giao diện Tailwind 4, chữ Inter, mobile trước (không tràn ngang ở 375px, input 16px). Công thức dùng KaTeX. Lệnh: `npm run dev`, `npm run build` (tsc + vite), `npm run lint` (chỉ cảnh báo).

## 2. Thêm công cụ mới (quy trình)
1. Đọc `registry.ts`, mở một công cụ mẫu cùng môn.
2. Tạo thành phần trong `src/tools/<môn>/`, thêm mục vào TOOLS (id, subject, tên, mô tả, hình đại diện `ToolThumb`).
3. `npm run build`, mở `npm run dev`, kiểm ở 375px và desktop.
4. Commit + push `main` → Pages tự cập nhật (xem tab Actions). Thông điệp commit kết thúc bằng dòng Co-Authored-By theo hướng dẫn phiên.

## 3. Máy chủ video (`may-chu-video/`)
Quy trình: Gemini `gemini-3.1-pro-preview` (Vertex) soạn lời giải → kiểm số học máy (`tinh.py`) + LLM soát → giáo viên duyệt → TTS giọng → Manim dựng cố định (KHÔNG chạy mã do AI sinh) → SRT.
- `server.py` (API, hàng đợi 1 luồng, đăng nhập Google ID-token, danh sách giáo viên, link tải ký HMAC, luồng `keep_awake`), `han_muc.py` (5 video + 15 bản soạn/ngày/người, giờ VN, hoàn lượt khi lỗi, admin không giới hạn), `drive.py` (tải lên Drive thư mục "EduKit Video" bằng refresh token của chủ), `soan.py`, `tao_video.py`, `ve_hinh.py`, `hieu_ung.py`, `minh_hoa.py`, `giong.py`, `doc_de.py` (PDF/DOCX/ảnh), `goi_google.py`, `common.py`, `assets/stickers`.
- Kiểm tự động: `test_tinh.py`, `test_google.py`, `test_han_muc.py`. Chạy cục bộ ở `E:\TASK-AI\edukit-video` (cổng 8000, cấu hình ở `E:\TASK-AI\.claude\launch.json`); sửa máy chủ xong chép sang `may-chu-video/`.
- Triển khai: Cloud Run `edukit-video`, vùng asia-southeast1, 4 CPU/8Gi, max-instances 1, `--no-cpu-throttling`, ổ GCS `edukit-server-516915-video` gắn /data. Cập nhật: mở Cloud Shell → `git pull` repo → `cd may-chu-video` → `CLIENT_ID=<web client id> bash trien_khai.sh` (script tái dùng biến môi trường cũ và `~/.edukit-drive.env`). Tự động khi push: `cai_tu_dong.sh` (chạy một lần) + `cloudbuild.yaml` (nền `Dockerfile.base` dùng lại theo mã băm, mã `Dockerfile.app`, `gcloud run deploy --image`); chỉ kích hoạt khi sửa `may-chu-video/**` trên main. Dockerfile chép `*.py` nên tệp mới không bị sót. Chi tiết ở `may-chu-video/README.md`. Chất lượng mặc định `VIDEO_QUALITY=qh` (Full HD).
- GCP project `edukit-server-516915`. Web client ID: `324555765437-t3mdhgp9pkdnp1pi3n0bndnnppdm1dpc.apps.googleusercontent.com`.

### Đề nhiều bài và ghép video (đã làm 2026-12-15)
- `src/video/problems.ts` `splitExam`: tách đề theo "Bài/Câu n"; mọi câu có phương án A-D gộp thành MỘT mục "Phần trắc nghiệm" đứng đầu. Tối đa 7 bài tự luận + 1 phần trắc nghiệm (hằng `MAX_ESSAY`, `MAX_PARTS` ở `VideoTool.tsx`; máy chủ `MAX_PARTS=8` trong `server.py`).
- Mỗi bài một job (một lượt video). Khi gửi nhiều bài, giao diện gửi `seq {group,i,n,label,prev,next}`; `soan.py` `sequence_note()` dặn AI nối mạch (chỉ bài đầu chào, chỉ bài cuối tạm biệt, bài giữa "sang bài tiếp"). Phần trắc nghiệm dùng `MCQ_NOTE` (mỗi câu 1-2 cảnh, tới 40 cảnh).
- Ghép: `POST /merge {jobs:[id...]}` → job `merged=True`, bước hàng đợi `ghep` chạy `ghep.py` (ffmpeg nối `-c copy`, nếu lỗi thì mã hóa lại; có chương và phụ đề dời mốc). Không tốn lượt. Giao diện: ô chọn ở "Video của tôi" + nút "Ghép cả đề".
- Hình học: `common.complete_ticks` tự thêm dấu bằng nhau cho đoạn còn thiếu (từ checks length_ratio=1/trung điểm). Neon lóe theo lời: scene `cues` [{say: cụm chép nguyên văn từ say, ids}], thời điểm ước bằng `common.cue_time` (chia theo số tiếng), `dung.py` `flash()` dùng updater theo `renderer.time` + tiếng ding. Test: `test_hinh.py`.
- Số đo trên hình: đối tượng `length`/`angle` có `label`; `common.check_measures` kiểm đúng tỉ lệ tọa độ. Nét đậm nhạt: `dung.stroke()`; ý chính (pin phat_hien/ghi_nho/dap_so) thì neon giữ sáng.
- Cloud Run chặn phản hồi nguyên khối >32 MB: `/jobs/{id}/video` phải gửi theo từng phần (Range, tối đa 8 MB).
- Hình chỉ vẽ SAU khi lời đọc nhắc tới (`draw_time`, `show_plan` trong common.py): tìm tên điểm trong `say`, ký hiệu chờ hết câu. Thử bằng `test_ve_sau_loi.py`.
- Giọng nữ xưng "cô", nam xưng "thầy" (`FEMALE`, `match_voice` trong common.py). Đổi giọng hay STYLE_PRESETS thì chạy `may-chu-video/tao_mau_giong.py` để tạo lại tệp "Nghe thử" trong public/giong.
- Ký hiệu trên hình nét mảnh (`MARK`), mỗi nhóm bằng nhau một màu (`GROUP_COLORS`); cung của góc lớn tự vẽ ra ngoài góc nhỏ cùng đỉnh (`radius`). Dấu ° đi qua `safe()` (phông không có, để nguyên là mất).
- Đọc hình: `doc_de.py` PROMPT bắt ghi mọi dữ kiện hình vào đoạn "Theo hình vẽ", số nội suy ghi "khoảng"/"(đọc từ hình)".

## 4. Quy tắc an toàn (bắt buộc)
- Không in, không chép, không đưa lên web/GitHub/cloud tệp `E:/AI video/video-huongdan-giaitoan/gcp-key.json`; không dùng nó để dựng hạ tầng.
- Client secret OAuth chỉ dán vào Cloud Shell, không dán vào chat.
- Email người dùng là riêng tư (chỉ có trên trang quyền riêng tư vì họ đồng ý).
- Không tự bật auto-merge, không đăng/gửi/đổi cài đặt khi chưa được đồng ý.

## 5. Lỗi đã gặp
- Manim dựng trong %TEMP% thì dvisvgm (MiKTeX) lỗi → dựng trong thư mục dự án.
- Vertex từ chối `response_schema` có enum chứa chuỗi rỗng; sửa schema trong `soan.py` thì chạy soạn thật một lần để kiểm.
- Test hạn mức: DEV_LOGIN là admin, muốn thử người thường dùng `server.app.dependency_overrides[server.current_user]`.
- Cloud Run cần bật `drive.googleapis.com`; lấy refresh token bằng `lay_quyen_drive.py` (dán địa chỉ localhost sau khi cấp quyền, mã chỉ dùng một lần).

## 6. Việc còn dở
- Chưa thử thật trên trang: đăng nhập Google, soạn → duyệt → dựng Full HD trên Cloud Run (thời gian dựng chưa biết), tải xuống, đẩy Drive.
- Chưa bật tự xóa video trong bucket (lệnh ở README); chưa có nút "Lưu vào Drive của tôi"; nên đặt cảnh báo ngân sách.
- Người dùng nói "Để sau": vẽ đồ thị hàm số, đường tròn, cung trong video. Không làm trừ khi được yêu cầu.
