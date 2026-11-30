"""Internal HTTP service. Put behind private networking or a TLS reverse proxy."""
import hmac
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from voice_engine import VoiceEngine, VOICES, Busy

secret = os.environ.get("CONVERGE_VOICE_SECRET", "")
if len(secret) < 32:
    raise RuntimeError("CONVERGE_VOICE_SECRET must contain at least 32 characters.")
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
from kokoro import KPipeline
engine = VoiceEngine(lambda lang: KPipeline(lang_code=lang, device="cpu"))
engine.warm()

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(10)
    def log_message(self, fmt, *args):
        # Do not log request text, credentials or URLs.
        pass
    def send(self, status, data, kind="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)
    def error_json(self, status, message):
        self.send(status, json.dumps({"error": message}).encode())
    def authorized(self):
        return hmac.compare_digest(self.headers.get("Authorization", "").encode(), ("Bearer "+secret).encode())
    def do_GET(self):
        if not self.authorized():
            return self.error_json(401, "Unauthorized")
        if self.path == "/health":
            return self.send(200, b'{"ready":true}')
        if self.path.startswith("/preview/"):
            voice = self.path[len("/preview/"):]
            try:
                return self.send(200, engine.preview(voice), "audio/wav")
            except ValueError:
                return self.error_json(404, "Unknown voice")
        return self.error_json(404, "Not found")
    def do_POST(self):
        if not self.authorized():
            return self.error_json(401, "Unauthorized")
        if self.path != "/synthesize":
            return self.error_json(404, "Not found")
        if self.headers.get("Transfer-Encoding") or self.headers.get_content_type() != "application/json":
            return self.error_json(415, "JSON required")
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096:
                return self.error_json(413, "Request size invalid")
            payload = json.loads(self.rfile.read(size))
            data = engine.synthesize(payload)
        except Busy:
            return self.error_json(429, "Speech worker busy")
        except (ValueError, TypeError, UnicodeError):
            return self.error_json(400, "Invalid speech request or duration")
        except Exception:
            return self.error_json(503, "Speech unavailable")
        return self.send(200, data, "audio/wav")

if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8765), Handler).serve_forever()
