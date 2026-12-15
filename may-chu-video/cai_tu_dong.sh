#!/usr/bin/env bash
# Chạy MỘT LẦN trong Cloud Shell: cài việc tự dựng và triển khai máy chủ video mỗi khi push lên GitHub.
#   cd ~/edukit && git pull && bash may-chu-video/cai_tu_dong.sh
# Điều kiện: đã chạy trien_khai.sh ít nhất một lần (dịch vụ edukit-video đã có).
set -euo pipefail
cd "$(dirname "$0")/.."   # thư mục gốc của repo

PROJECT=$(gcloud config get-value project 2>/dev/null)
[[ $PROJECT ]] || { echo "Chưa chọn dự án: gcloud config set project edukit-server-516915"; exit 1; }
REGION=asia-southeast1
OWNER=${OWNER:-gachip1234}
REPO=${REPO:-edukit}
BUILDER=edukit-build
BUILDER_EMAIL=$BUILDER@$PROJECT.iam.gserviceaccount.com
RUNNER=edukit-video@$PROJECT.iam.gserviceaccount.com

gcloud run services describe edukit-video --region $REGION >/dev/null ||
  { echo "Chưa có dịch vụ edukit-video. Hãy chạy trien_khai.sh trước."; exit 1; }

gcloud services enable cloudbuild.googleapis.com artifactregistry.googleapis.com run.googleapis.com

gcloud artifacts repositories describe edukit --location $REGION >/dev/null 2>&1 ||
  gcloud artifacts repositories create edukit --repository-format=docker --location $REGION

# tài khoản chuyên dựng: chỉ được ghi hình ảnh, cập nhật dịch vụ Cloud Run và ghi nhật ký
gcloud iam service-accounts describe "$BUILDER_EMAIL" >/dev/null 2>&1 || {
  gcloud iam service-accounts create $BUILDER
  sleep 15
}
for role in roles/artifactregistry.writer roles/run.admin roles/logging.logWriter roles/storage.objectViewer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$BUILDER_EMAIL" --role "$role" --condition=None >/dev/null
done
gcloud iam service-accounts add-iam-policy-binding "$RUNNER" \
  --member "serviceAccount:$BUILDER_EMAIL" --role roles/iam.serviceAccountUser >/dev/null

echo "Dựng lần đầu (có cả nền nên mất khoảng 10 phút, các lần sau chỉ 1-2 phút)..."
gcloud builds submit . --config may-chu-video/cloudbuild.yaml \
  --service-account "projects/$PROJECT/serviceAccounts/$BUILDER_EMAIL" --region global

echo "Tạo trình kích hoạt theo GitHub..."
if gcloud builds triggers create github --name edukit-video-tu-dong --region global \
    --repo-owner "$OWNER" --repo-name "$REPO" --branch-pattern '^main$' \
    --build-config may-chu-video/cloudbuild.yaml --included-files 'may-chu-video/**' \
    --service-account "projects/$PROJECT/serviceAccounts/$BUILDER_EMAIL"; then
  echo "Xong. Từ nay push thay đổi trong may-chu-video lên main là máy chủ tự cập nhật."
else
  echo
  echo "Chưa nối được GitHub. Hãy kết nối kho một lần rồi chạy lại đúng lệnh này:"
  echo "  https://console.cloud.google.com/cloud-build/triggers/connect?project=$PROJECT"
  echo "  (chọn GitHub (Cloud Build GitHub App) > đăng nhập GitHub > chọn kho $OWNER/$REPO > Connect)"
  exit 1
fi
