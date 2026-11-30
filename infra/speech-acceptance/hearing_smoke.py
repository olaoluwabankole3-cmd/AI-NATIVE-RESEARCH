"""Real local recognition of a synthetic test phrase. Network disabled by Docker."""
import time
from pathlib import Path
from faster_whisper import WhisperModel
from hearing_engine import HearingEngine
started=time.monotonic()
model=WhisperModel("/opt/hearing-model",device="cpu",compute_type="int8",cpu_threads=2,num_workers=1,local_files_only=True)
engine=HearingEngine(model)
print("Model load seconds:",round(time.monotonic()-started,2),flush=True)
started=time.monotonic()
result=engine.transcribe(Path("/test-output/fixture.wav").read_bytes())
text=result["text"].lower()
assert result["reviewRequired"] and result["language"]=="en"
assert "research" in text and ("five" in text or "5" in text) and "unit" in text, "Expected test phrase not recognized"
print("PASS: offline Whisper recognized key words in Kokoro speech; recognition seconds:",round(time.monotonic()-started,2),flush=True)
