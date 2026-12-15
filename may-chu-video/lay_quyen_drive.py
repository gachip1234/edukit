"""Cho máy chủ quyền lưu video vào Drive của chủ trang. Chạy một lần trong Cloud Shell:

    python3 lay_quyen_drive.py

Cần OAuth client loại "Desktop app". Quyền xin là drive.file: chỉ đụng tới tệp do chính công cụ này tạo.
Kết quả ghi vào ~/.edukit-drive.env (ngoài thư mục mã nguồn), trien_khai.sh tự đọc.
"""
import json
import os
import shlex
import sys
import urllib.error
import urllib.parse
import urllib.request
from getpass import getpass
from pathlib import Path

SCOPE = "https://www.googleapis.com/auth/drive.file"
REDIRECT = "http://localhost"
OUT = Path.home() / ".edukit-drive.env"


def post(url, data, headers=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers or {}), timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as e:
        sys.exit(f"Google báo lỗi {e.code}: {e.read().decode(errors='replace')}")


def code_from(pasted):
    """Lấy mã từ địa chỉ trình duyệt sau khi đồng ý (hoặc chính mã đó)."""
    query = urllib.parse.parse_qs(urllib.parse.urlparse(pasted.strip()).query)
    return query["code"][0] if "code" in query else pasted.strip()


def main():
    client_id = input("Client ID (loại Desktop app): ").strip()
    client_secret = getpass("Client secret (không hiện khi dán): ").strip()
    params = {"client_id": client_id, "redirect_uri": REDIRECT, "response_type": "code", "scope": SCOPE,
              "access_type": "offline", "prompt": "consent"}
    print("\n1. Mở liên kết này, chọn tài khoản Drive 5TB, bấm Cho phép:\n")
    print("https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode(params))
    print("\n2. Trình duyệt sẽ báo không truy cập được trang localhost. Đó là bình thường:")
    print("   sao chép TOÀN BỘ địa chỉ trên thanh địa chỉ rồi dán vào đây.\n")
    code = code_from(input("Địa chỉ: "))
    token = post("https://oauth2.googleapis.com/token", urllib.parse.urlencode({
        "code": code, "client_id": client_id, "client_secret": client_secret,
        "redirect_uri": REDIRECT, "grant_type": "authorization_code"}).encode())
    if "refresh_token" not in token:
        sys.exit("Google không trả mã lâu dài. Hãy chạy lại.")
    folder = post("https://www.googleapis.com/drive/v3/files",
                  json.dumps({"name": "EduKit Video", "mimeType": "application/vnd.google-apps.folder"}).encode(),
                  {"Authorization": f"Bearer {token['access_token']}", "Content-Type": "application/json"})
    values = {"DRIVE_CLIENT_ID": client_id, "DRIVE_CLIENT_SECRET": client_secret,
              "DRIVE_REFRESH_TOKEN": token["refresh_token"], "DRIVE_FOLDER_ID": folder["id"]}
    OUT.touch(mode=0o600)
    os.chmod(OUT, 0o600)
    OUT.write_text("".join(f"{k}={shlex.quote(v)}\n" for k, v in values.items()), encoding="utf-8")
    print(f"\nXong. Đã tạo thư mục 'EduKit Video' trong Drive. Giờ chạy: bash trien_khai.sh")


if __name__ == "__main__":
    main()
