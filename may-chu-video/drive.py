"""Tải video lên Google Drive của chủ trang (OAuth) và chia sẻ riêng cho email giáo viên.
Không dùng tài khoản dịch vụ: loại đó không có dung lượng Drive cá nhân."""
import os

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload


def upload(path, name, teacher_email):
    cred = Credentials(None, refresh_token=os.environ["DRIVE_REFRESH_TOKEN"],
                       client_id=os.environ["DRIVE_CLIENT_ID"], client_secret=os.environ["DRIVE_CLIENT_SECRET"],
                       token_uri="https://oauth2.googleapis.com/token",
                       scopes=["https://www.googleapis.com/auth/drive.file"])
    service = build("drive", "v3", credentials=cred, cache_discovery=False)
    meta = {"name": name}
    if os.environ.get("DRIVE_FOLDER_ID"):
        meta["parents"] = [os.environ["DRIVE_FOLDER_ID"]]
    file = service.files().create(body=meta, media_body=MediaFileUpload(str(path), mimetype="video/mp4", resumable=True),
                                  fields="id,webViewLink").execute()
    try:
        service.permissions().create(fileId=file["id"], sendNotificationEmail=False,
                                     body={"type": "user", "role": "reader", "emailAddress": teacher_email}).execute()
    except HttpError as e:  # ví dụ chủ Drive tự tạo video: đã là chủ tệp, không chia sẻ được cho chính mình
        print("Không chia sẻ được trên Drive:", e, flush=True)
    return file["webViewLink"]
