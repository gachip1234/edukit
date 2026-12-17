"""Bước 2: giọng đọc Gemini-TTS. Chạy: python giong.py thu_muc_ra"""
import hashlib
import json
import os
import sys
import wave
from concurrent.futures import ThreadPoolExecutor

from google.genai import types

from common import FEMALE, mascot_name, read_options, spell
from goi_google import generate, make_client

VOICE = os.environ.get("TTS_VOICE", "Puck")
MODEL = os.environ.get("TTS_MODEL", "gemini-3.1-flash-tts-preview")
STYLE = ("Đọc CHÍNH XÁC lời thoại, không thêm không bớt, không đọc phần chỉ dẫn này. Nhân vật: thầy Cú dạy Toán "
         "vui tính, hài hước, diễn cảm như lồng tiếng hoạt hình, giọng miền Nam, nhịp nhanh gọn. Cảm xúc đoạn này: ")
CUSTOM = ("Đọc CHÍNH XÁC lời thoại, không thêm không bớt, không đọc phần chỉ dẫn này. Giáo viên dạy Toán. "
          "Phong cách giọng đọc yêu cầu: {style}. Cảm xúc đoạn này: ")
MOODS = {"hao_hung": "hào hứng, tràn năng lượng", "vui_nhon": "tinh nghịch, vừa nói vừa cười",
         "bi_an": "thì thầm bí ẩn rồi bật lên bất ngờ", "hoi_hop": "hồi hộp, ngân dài chờ đáp án",
         "nhan_manh": "dặn dò dứt khoát, nhấn từng từ khóa", "tu_hao": "reo lên sung sướng, khen học trò",
         "am_ap": "ấm áp, thân thiện"}


def lead_for(voice, style, name="Cú"):
    """Lời chỉ dẫn cho máy đọc theo giọng, phong cách và tên linh thú."""
    lead = CUSTOM.format(style=style.strip()) if style.strip() else STYLE
    return lead.replace("thầy Cú", f"{'cô' if voice in FEMALE else 'thầy'} {name}")


def main():
    out = sys.argv[1]
    scenes = json.load(open(f"{out}/script.json", encoding="utf-8"))["scenes"]
    os.makedirs(f"{out}/audio", exist_ok=True)
    opt = read_options(out)
    voice = opt.get("voice") or VOICE
    name = mascot_name(opt)
    lead = lead_for(voice, opt.get("style", ""), name)
    client = make_client()
    cfg = types.GenerateContentConfig(response_modalities=["AUDIO"], speech_config=types.SpeechConfig(
        voice_config=types.VoiceConfig(prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice))))

    def seconds(path):
        with wave.open(path) as w:
            return w.getnframes() / w.getframerate()

    def synth(scene):
        text = spell(scene["say"])
        prompt = f"{lead}{MOODS.get(scene.get('mood'), MOODS['hao_hung'])}.\n\nLời thoại: {text}"
        # tên file theo nội dung: sửa lời thì đọc lại, không sửa thì dùng lại
        name = hashlib.md5(f"{MODEL}|{voice}|{prompt}".encode()).hexdigest()[:12]
        path = f"{out}/audio/{name}.wav"
        if not os.path.exists(path):
            words = len(text.split())
            lo, hi = words / 6.0, words / 2.0 + 2.5  # quá ngắn = bỏ chữ, quá dài = thêm lời
            best = None
            for k in range(4):
                try:
                    r, _ = generate(client, MODEL, prompt, config=cfg,
                                    check=lambda r: r.candidates[0].content.parts[0].inline_data.data)
                    pcm = r.candidates[0].content.parts[0].inline_data.data
                except Exception as e:
                    print(f"  {scene['id']} lỗi: {str(e)[:150]}", flush=True)
                    # phong cách giáo viên nhập có thể bị Google chặn: quay về giọng mặc định cho đoạn này
                    prompt = f"{lead_for(voice, '', name)}{MOODS['am_ap']}.\n\nLời thoại: {text}"
                    continue
                d = len(pcm) / 48000  # 24 kHz, 16 bit, 1 kênh
                score = 0 if lo <= d <= hi else min(abs(d - lo), abs(d - hi))
                if best is None or score < best[0]:
                    best = (score, pcm)
                if score == 0:
                    break
            if best is None:
                raise SystemExit(f"Không tạo được giọng cho {scene['id']}")
            with wave.open(path, "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(24000)
                w.writeframes(best[1])
            if best[0]:
                print(f"  {scene['id']}: độ dài bất thường, cần nghe lại", flush=True)
        return {"file": os.path.abspath(path), "dur": round(seconds(path), 3)}

    with ThreadPoolExecutor(2) as ex:
        audio = list(ex.map(synth, scenes))
    json.dump(audio, open(f"{out}/audio.json", "w"), indent=1)
    print(f"Tổng lời thoại: {sum(a['dur'] for a in audio):.1f}s")


if __name__ == "__main__":
    main()
