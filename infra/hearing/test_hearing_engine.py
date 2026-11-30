import unittest
import io
import wave
from types import SimpleNamespace
import numpy as np
from hearing_engine import parse_audio,HearingEngine,Busy
def wav(samples=16000, amplitude=1000):
    b=io.BytesIO()
    with wave.open(b,"wb") as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(16000)
        w.writeframes(np.full(samples,amplitude,dtype="<i2").tobytes())
    return b.getvalue()
class MockModel:
    def transcribe(self,audio,**options):
        assert options["language"]=="en" and options["vad_filter"]
        return iter([SimpleNamespace(text=" Test question. ")]),None
class HearingTests(unittest.TestCase):
    def test_format(self):
        self.assertEqual(len(parse_audio(wav())),16000)
        for invalid in (wav(3999),wav(320001),b"bad"):
            with self.assertRaises(ValueError):parse_audio(invalid)
    def test_transcript_and_silence(self):
        engine=HearingEngine(MockModel())
        self.assertEqual(engine.transcribe(wav())["text"],"Test question.")
        self.assertEqual(engine.transcribe(wav(amplitude=0))["text"],"")
        self.assertTrue(engine.transcribe(wav())["reviewRequired"])
    def test_limits(self):
        engine=HearingEngine(MockModel())
        for _ in range(6):engine.transcribe(wav())
        with self.assertRaises(Busy):engine.transcribe(wav())
if __name__=="__main__":unittest.main()
