import unittest
import io
import wave
import numpy as np
from voice_engine import VoiceEngine, validate, Busy, VOICES, SAMPLE_RATE

class VoiceTests(unittest.TestCase):
    def setUp(self):
        self.engine = VoiceEngine(lambda lang: lambda text, **kwargs: iter([("", "", np.zeros(240, dtype=np.float32))]))

    def test_validate(self):
        self.assertEqual(validate({"text":" Hello  world ","voice":"aria"}), ("Hello world","aria",1.0))
        for bad in ({"text":"x","voice":"../secret"},{"text":"x"*451,"voice":"aria"},{"text":"x","voice":"aria","speed":True},{"text":"x","voice":"aria","speed":float("nan")}):
            with self.assertRaises(ValueError):
                validate(bad)

    def test_wav_and_cached_previews(self):
        self.engine.warm()
        self.assertEqual(set(self.engine.previews), set(VOICES))
        data = self.engine.preview("aria")
        with wave.open(io.BytesIO(data), "rb") as wav:
            self.assertEqual((wav.getnchannels(),wav.getsampwidth(),wav.getframerate(),wav.getnframes()), (1,2,SAMPLE_RATE,240))
        self.assertIs(data, self.engine.preview("aria"))

    def test_rate_limit_and_busy(self):
        self.engine.lock.acquire()
        try:
            with self.assertRaises(Busy):
                self.engine.synthesize({"text":"Hello","voice":"aria"})
        finally:
            self.engine.lock.release()
        for _ in range(8):
            self.engine.synthesize({"text":"Hello","voice":"aria"})
        with self.assertRaises(Busy):
            self.engine.synthesize({"text":"Hello","voice":"aria"})

    def test_duration_cap(self):
        worker = VoiceEngine(lambda lang: lambda text, **kwargs: iter([("", "", np.zeros(SAMPLE_RATE*30+1,dtype=np.float32))]))
        with self.assertRaises(ValueError):
            worker.synthesize({"text":"Hello","voice":"aria"})

if __name__ == "__main__":
    unittest.main()
