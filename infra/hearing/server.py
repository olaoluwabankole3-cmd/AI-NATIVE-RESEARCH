"""Authenticated local hearing worker. Never expose directly to the Internet."""
import os
import json
import hmac
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from hearing_engine import HearingEngine,Busy,MAX_BYTES

secret=os.environ.get("CONVERGE_HEARING_SECRET","")
if len(secret)<32:
    raise RuntimeError("Set CONVERGE_HEARING_SECRET to at least 32 characters.")
os.environ["HF_HUB_OFFLINE"]="1"
os.environ["HF_HUB_DISABLE_TELEMETRY"]="1"
from faster_whisper import WhisperModel
model=WhisperModel("/opt/hearing-model",device="cpu",compute_type="int8",cpu_threads=2,num_workers=1,local_files_only=True)
engine=HearingEngine(model)

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(10)
    def log_message(self,fmt,*args):
        pass
    def reply(self,status,body):
        data=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.end_headers()
        self.wfile.write(data)
    def authorized(self):
        return hmac.compare_digest(self.headers.get("Authorization","").encode(),("Bearer "+secret).encode())
    def do_GET(self):
        if not self.authorized():
            return self.reply(401,{"error":"Unauthorized"})
        if self.path=="/health":
            return self.reply(200,{"ready":True})
        return self.reply(404,{"error":"Not found"})
    def do_POST(self):
        if not self.authorized():
            return self.reply(401,{"error":"Unauthorized"})
        if self.path!="/transcribe":
            return self.reply(404,{"error":"Not found"})
        if self.headers.get("Transfer-Encoding") or self.headers.get_content_type()!="audio/wav":
            return self.reply(415,{"error":"PCM WAV required"})
        try:
            size=int(self.headers.get("Content-Length","0"))
            if not 44<size<=MAX_BYTES:
                return self.reply(413,{"error":"Audio too large"})
            data=self.rfile.read(size)
            if len(data)!=size:
                return self.reply(400,{"error":"Incomplete audio"})
            result=engine.transcribe(data)
        except Busy:
            return self.reply(429,{"error":"Hearing worker busy"})
        except (ValueError,TypeError):
            return self.reply(400,{"error":"Invalid audio"})
        except Exception:
            return self.reply(503,{"error":"Transcription unavailable"})
        return self.reply(200,result)

if __name__=="__main__":
    ThreadingHTTPServer(("0.0.0.0",8766),Handler).serve_forever()
