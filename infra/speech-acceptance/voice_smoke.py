"""Real Kokoro test with network disabled by Docker. Synthetic, non-personal text only."""
import io
import time
import wave
import audioop
from pathlib import Path
from kokoro import KPipeline
from voice_engine import VoiceEngine,VOICES
started=time.monotonic()
engine=VoiceEngine(lambda lang:KPipeline(lang_code=lang,device="cpu"))
engine.warm()
assert set(engine.previews)==set(VOICES)
for voice, data in engine.previews.items():
    with wave.open(io.BytesIO(data),"rb") as w:
        assert w.getnchannels()==1 and w.getsampwidth()==2 and w.getframerate()==24000
        assert 0<w.getnframes()<=720000
        assert audioop.rms(w.readframes(w.getnframes()),2)>100
    print("PASS: non-silent offline Kokoro preset",voice,flush=True)
print("Warm six voices seconds:",round(time.monotonic()-started,2),flush=True)
started=time.monotonic()
data=engine.synthesize({"text":"The research team measured five units.","voice":"aria"})
Path("/test-output/publish.wav").write_bytes(data)
with wave.open(io.BytesIO(data),"rb") as w:
    raw=audioop.ratecv(w.readframes(w.getnframes()),2,1,24000,16000,None)[0]
with wave.open("/test-output/fixture.wav","wb") as w:
    w.setnchannels(1);w.setsampwidth(2);w.setframerate(16000);w.writeframes(raw)
print("PASS: offline dynamic speech; synthesis seconds:",round(time.monotonic()-started,2),flush=True)
