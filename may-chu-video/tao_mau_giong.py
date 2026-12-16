"""Tạo tệp "Nghe thử" cho từng giọng và từng phong cách có sẵn. Chạy tay khi đổi giọng hoặc phong cách:
GCP_KEY=... python tao_mau_giong.py   (ghi vào ../public/giong)"""
import subprocess
import tempfile
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from google.genai import types

from common import FEMALE, spell
from goi_google import generate, make_client
from giong import MODEL, MOODS, lead_for
from server_voices import VOICES

OUT = Path(__file__).resolve().parent.parent / "public" / "giong"
# (mã tệp, phong cách: chép đúng STYLE_PRESETS của VideoTool.tsx, câu mẫu)
PRESETS = [
    ("", "", "Chào các em nha! Hôm nay {toi} dẫn tụi mình phá án tam giác A B C. Dễ ợt hà, làm liền nghen!"),
    ("kechuyen", "kể chuyện phiêu lưu hấp dẫn, gọi học sinh là các nhà thám hiểm",
     "Hỡi các nhà thám hiểm! Trước mắt chúng ta là tam giác A B C bí ẩn. Theo {toi}, lên đường thôi!"),
    ("onthi", "nghiêm túc, rõ ràng, chậm rãi, ít đùa, nhắc lỗi hay mất điểm",
     "Các em chú ý. Khi chứng minh hai tam giác bằng nhau, phải viết đúng thứ tự đỉnh, nếu không sẽ mất điểm."),
    ("nhenhang", "dịu dàng, kiên nhẫn, động viên học sinh, gọi các con",
     "Các con ơi, bài này không khó đâu. Mình cùng {toi} làm từng bước thật chậm nhé. Các con làm được mà."),
    ("bac", "giọng miền Bắc, thân thiện, hóm hỉnh",
     "Chào các em nhé! Hôm nay {toi} trò mình cùng xử gọn bài tam giác A B C. Dễ lắm đấy, làm luôn nào!"),
]


def main():
    client = make_client()

    def make(job):
        voice, (key, style, text) = job
        text = spell(text.format(toi="cô" if voice in FEMALE else "thầy"))
        cfg = types.GenerateContentConfig(response_modalities=["AUDIO"], speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice))))
        prompt = f"{lead_for(voice, style)}{MOODS['hao_hung' if not key else 'am_ap']}.\n\nLời thoại: {text}"
        r, _ = generate(client, MODEL, prompt, config=cfg, check=lambda r: r.candidates[0].content.parts[0].inline_data.data)
        name = f"{voice}-{key}" if key else voice
        with tempfile.TemporaryDirectory() as tmp:
            with wave.open(f"{tmp}/a.wav", "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(24000)
                w.writeframes(r.candidates[0].content.parts[0].inline_data.data)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{tmp}/a.wav", "-b:a", "64k", OUT / f"{name}.mp3"], check=True)
        print(name, flush=True)

    with ThreadPoolExecutor(2) as ex:
        list(ex.map(make, [(v["id"], p) for v in VOICES for p in PRESETS]))


main()
