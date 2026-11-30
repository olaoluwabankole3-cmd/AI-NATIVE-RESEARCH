"""Bounded local Whisper inference; no remote inference calls or audio files."""
import io
import wave
import math
import threading
import time
from collections import deque

RATE = 16000
MAX_SECONDS = 20
MAX_BYTES = 44 + RATE * 2 * MAX_SECONDS

class Busy(Exception):
    pass

def parse_audio(data):
    import numpy as np
    if not isinstance(data, bytes) or not 44 < len(data) <= MAX_BYTES:
        raise ValueError("Invalid audio size.")
    if data[:4] != b"RIFF" or int.from_bytes(data[4:8], "little") != len(data)-8 or data[8:16] != b"WAVEfmt " or int.from_bytes(data[16:20],"little") != 16 or data[36:40] != b"data" or int.from_bytes(data[40:44],"little") != len(data)-44 or (len(data)-44)%2:
        raise ValueError("Expected canonical PCM WAV.")
    try:
        with wave.open(io.BytesIO(data),"rb") as wav:
            if (wav.getnchannels(),wav.getsampwidth(),wav.getframerate(),wav.getcomptype()) != (1,2,RATE,"NONE"):
                raise ValueError("Expected 16 kHz mono PCM16.")
            frames=wav.getnframes()
            if not RATE//4 <= frames <= RATE*MAX_SECONDS:
                raise ValueError("Unsupported clip duration.")
            audio=np.frombuffer(wav.readframes(frames),dtype="<i2").astype(np.float32)/32768.0
    except (wave.Error,EOFError) as exc:
        raise ValueError("Invalid WAV.") from exc
    return audio

class HearingEngine:
    def __init__(self, model):
        self.model=model
        self.lock=threading.Lock()
        self.started=deque()

    def transcribe(self, data):
        import numpy as np
        audio=parse_audio(data)
        if not self.lock.acquire(blocking=False):
            raise Busy()
        try:
            now=time.monotonic()
            while self.started and self.started[0]<=now-60:
                self.started.popleft()
            if len(self.started)>=6:
                raise Busy()
            self.started.append(now)
            duration=len(audio)/RATE
            if float(np.max(np.abs(audio))) < 0.008:
                return {"text":"","duration":round(duration,3),"language":"en","reviewRequired":True}
            segments,_=self.model.transcribe(audio,language="en",task="transcribe",beam_size=3,vad_filter=True,condition_on_previous_text=False,temperature=0.0)
            text=" ".join(s.text.strip() for s in segments if s.text.strip()).strip()
            text=" ".join(text.split())[:2000]
            return {"text":text,"duration":round(duration,3),"language":"en","reviewRequired":True}
        finally:
            self.lock.release()
