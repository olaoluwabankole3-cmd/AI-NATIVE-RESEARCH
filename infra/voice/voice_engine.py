"""Converge-owned CPU speech engine. No inference-provider calls."""
import io
import math
import wave
import threading
import time
from collections import deque

VOICES = {
    "aria": ("a", "af_heart"),
    "bella": ("a", "af_bella"),
    "atlas": ("a", "am_fenrir"),
    "orion": ("a", "am_michael"),
    "lyra": ("b", "bf_emma"),
    "sirius": ("b", "bm_george"),
}
SAMPLE_RATE = 24000
MAX_SECONDS = 30
MAX_TEXT = 450
PREVIEW_TEXT = "Hello. I am a Converge AI specialist. I can contribute to your research and help you explore new ideas."
class Busy(Exception):
    pass

def validate(payload):
    if not isinstance(payload, dict) or set(payload) - {"text", "voice", "speed"}:
        raise ValueError("Invalid speech request.")
    text, voice, speed = payload.get("text"), payload.get("voice"), payload.get("speed", 1)
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT or any(ord(c) < 32 and c not in "\n\r\t" for c in text):
        raise ValueError("Text must contain 1 to 450 characters.")
    if not isinstance(voice, str) or voice not in VOICES:
        raise ValueError("Unknown synthetic voice.")
    if isinstance(speed, bool) or not isinstance(speed, (int, float)) or not math.isfinite(speed) or not 0.85 <= speed <= 1.15:
        raise ValueError("Unsupported speed.")
    return " ".join(text.split()), voice, float(speed)

class VoiceEngine:
    def __init__(self, pipeline_factory):
        self.factory = pipeline_factory
        self.pipelines = {}
        self.lock = threading.Lock()
        self.started = deque()
        self.previews = {}

    def _generate(self, text, voice, speed):
        import numpy as np
        lang, source = VOICES[voice]
        if lang not in self.pipelines:
            self.pipelines[lang] = self.factory(lang)
        chunks, count = [], 0
        for _, _, audio in self.pipelines[lang](text, voice=source, speed=speed):
            if audio is None:
                continue
            pcm = np.asarray(audio.detach().cpu().numpy() if hasattr(audio, "detach") else audio, dtype=np.float32)
            if pcm.ndim != 1 or not np.isfinite(pcm).all():
                raise RuntimeError("Invalid audio output.")
            count += len(pcm)
            if count > SAMPLE_RATE * MAX_SECONDS:
                raise ValueError("Speech exceeds the duration limit.")
            chunks.append((np.clip(pcm, -1, 1) * 32767).astype("<i2").tobytes())
        if not count:
            raise RuntimeError("No audio generated.")
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(SAMPLE_RATE)
            wav.writeframes(b"".join(chunks))
        return buf.getvalue()

    def warm(self):
        # Fixed, non-personal preview phrases only; warm every supported voice before readiness.
        for voice in VOICES:
            self.previews[voice] = self._generate(PREVIEW_TEXT, voice, 1.0)

    def preview(self, voice):
        if voice not in self.previews:
            raise ValueError("Unknown preview voice.")
        return self.previews[voice]

    def synthesize(self, payload):
        text, voice, speed = validate(payload)
        if not self.lock.acquire(blocking=False):
            raise Busy()
        try:
            now = time.monotonic()
            while self.started and self.started[0] <= now - 60:
                self.started.popleft()
            if len(self.started) >= 8:
                raise Busy()
            self.started.append(now)
            return self._generate(text, voice, speed)
        finally:
            self.lock.release()
