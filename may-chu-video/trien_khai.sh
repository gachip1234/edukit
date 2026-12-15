#!/usr/bin/env bash
# Đưa máy chủ tạo video lên Cloud Run. Chạy trong Google Cloud Shell: bash trien_khai.sh
# Lần đầu hỏi Client ID; các lần sau dùng lại cấu hình đang chạy. Không cần tệp khóa nào.
set -euo pipefail
cd "$(dirname "$0")"

PROJECT=${PROJECT:-edukit-server-516915}
REGION=${REGION:-asia-southeast1}
SERVICE=edukit-video
BUCKET=${BUCKET:-$PROJECT-video}
RUNNER=$SERVICE@$PROJECT.iam.gserviceaccount.com

gcloud config set project "$PROJECT"

# giá trị đang dùng trên máy chủ (rỗng nếu chưa triển khai lần nào)
current() {
  gcloud run services describe "$SERVICE" --region "$REGION" --format json 2>/dev/null |
    python3 -c 'import json,sys; print(next((e.get("value","") for e in json.load(sys.stdin)["spec"]["template"]["spec"]["containers"][0]["env"] if e["name"]==sys.argv[1]), ""))' "$1" 2>/dev/null || true
}

CLIENT_ID=${CLIENT_ID:-$(current GOOGLE_CLIENT_ID)}
[[ $CLIENT_ID ]] || read -rp "Dán Client ID loại Web application: " CLIENT_ID
[[ $CLIENT_ID == *.apps.googleusercontent.com ]] || { echo "Client ID phải kết thúc bằng .apps.googleusercontent.com"; exit 1; }
ADMIN=${ADMIN:-$(current ADMIN_EMAIL)}
if [[ ! $ADMIN ]]; then
  ME=$(gcloud config get-value account 2>/dev/null)
  read -rp "Email quản trị (Enter để dùng $ME): " ADMIN
  ADMIN=${ADMIN:-$ME}
fi
SECRET=$(current APP_SECRET) # giữ nguyên mã ký liên kết tải giữa các lần cập nhật
SECRET=${SECRET:-$(openssl rand -hex 32)}

ENVS="DATA_DIR=/data,GOOGLE_CLOUD_PROJECT=$PROJECT,GOOGLE_CLIENT_ID=$CLIENT_ID,ADMIN_EMAIL=$ADMIN,APP_SECRET=$SECRET"
ENVS+=",ALLOWED_ORIGIN=https://edukit.io.vn,VIDEO_QUALITY=${VIDEO_QUALITY:-qh},DAILY_VIDEOS=${DAILY_VIDEOS:-5}"

# Drive: lấy từ lay_quyen_drive.py, hoặc giữ cấu hình đang chạy
[[ -f $HOME/.edukit-drive.env ]] && source "$HOME/.edukit-drive.env"
for name in DRIVE_CLIENT_ID DRIVE_CLIENT_SECRET DRIVE_REFRESH_TOKEN DRIVE_FOLDER_ID; do
  value=${!name:-$(current "$name")}
  if [[ $value ]]; then ENVS+=",$name=$value"; fi
done
if [[ $ENVS == *DRIVE_REFRESH_TOKEN=* ]]; then
  echo "Video sẽ được lưu vào Drive."
else
  echo "Chưa cấu hình Drive (chạy python3 lay_quyen_drive.py nếu muốn)."
fi

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  aiplatform.googleapis.com drive.googleapis.com

# tài khoản chạy máy chủ: chỉ được gọi Vertex AI và đọc ghi đúng kho của nó
if ! gcloud iam service-accounts describe "$RUNNER" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$SERVICE"
  sleep 15 # tài khoản vừa tạo cần vài giây mới gán quyền được
fi
for role in roles/aiplatform.user roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$RUNNER" --role "$role" --condition=None >/dev/null
done
gcloud storage buckets describe "gs://$BUCKET" >/dev/null 2>&1 ||
  gcloud storage buckets create "gs://$BUCKET" --location "$REGION" --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$RUNNER" --role roles/storage.objectAdmin >/dev/null

# Một máy duy nhất vì hàng đợi nằm trong máy; CPU chạy cả khi không có yêu cầu để dựng video ở nền.
gcloud run deploy "$SERVICE" --source . --region "$REGION" --allow-unauthenticated \
  --service-account "$RUNNER" \
  --cpu 4 --memory 8Gi --min-instances 0 --max-instances 1 --no-cpu-throttling --timeout 300 \
  --execution-environment gen2 \
  --add-volume name=data,type=cloud-storage,bucket="$BUCKET" --add-volume-mount volume=data,mount-path=/data \
  --set-env-vars "$ENVS"

# máy chủ cần biết địa chỉ của mình để không bị tắt khi đang dựng video
URL=$(gcloud run services describe "$SERVICE" --region "$REGION" --format 'value(status.url)')
gcloud run services update "$SERVICE" --region "$REGION" --update-env-vars "SELF_URL=$URL" >/dev/null

echo
echo "Máy chủ đã chạy: $URL"
echo "Nếu chưa làm: GitHub > edukit > Settings > Secrets and variables > Actions > Variables,"
echo "  tạo biến VITE_VIDEO_API = $URL  rồi chạy lại 'Deploy to GitHub Pages' trong tab Actions."
