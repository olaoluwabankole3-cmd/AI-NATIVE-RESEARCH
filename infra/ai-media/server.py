"""Private media worker: publishes only the server-authorized PCM; never subscribes."""
import asyncio
import hmac
import json
import os
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from publisher import publish,pcm_frames,MAX_BYTES
secret=os.environ.get("CONVERGE_AI_MEDIA_SECRET","")
url=os.environ.get("CONVERGE_AI_MEDIA_LIVEKIT_URL","")
if len(secret)<32 or not url.startswith(("ws://","wss://")):
    raise RuntimeError("Configure private worker secret and LiveKit URL.")
lock=threading.Lock()
active={}
cancelled={}
class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(10)
    def log_message(self,*args):
        pass
    def reply(self,status,body):
        data=json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_POST(self):
        if not hmac.compare_digest(self.headers.get("Authorization","").encode(),("Bearer "+secret).encode()):
            return self.reply(401,{"error":"Unauthorized"})
        try:
            turn=str(uuid.UUID(self.headers.get("X-Turn","")))
        except ValueError:
            return self.reply(400,{"error":"Invalid turn"})
        if self.path=="/stop":
            with lock:
                now=time.time()
                for k in list(cancelled):
                    if cancelled[k]<now:
                        del cancelled[k]
                if len(cancelled)>=4096 and turn not in cancelled:
                    return self.reply(503,{"error":"Stop backlog"})
                cancelled[turn]=now+120
                if turn in active:
                    active[turn].set()
            return self.reply(200,{"stopped":True})
        if self.path!="/publish":
            return self.reply(404,{"error":"Not found"})
        try:
            deadline=float(self.headers.get("X-Deadline","0"))
            size=int(self.headers.get("Content-Length","0"))
            token=self.headers.get("X-Media-Token","")
            if not time.time()<deadline<=time.time()+50 or not 44<size<=MAX_BYTES or not 20<len(token)<=4096 or self.headers.get("Content-Type")!="audio/wav" or self.headers.get("Transfer-Encoding"):
                raise ValueError()
            data=self.rfile.read(size)
            if len(data)!=size:
                raise ValueError()
            pcm_frames(data)
        except (ValueError,TypeError):
            return self.reply(400,{"error":"Invalid media request"})
        with lock:
            if cancelled.get(turn,0)>time.time():
                return self.reply(409,{"error":"Turn stopped"})
            if active:
                return self.reply(429,{"error":"Media worker busy"})
            stop=threading.Event()
            active[turn]=stop
        try:
            completed=asyncio.run(publish(url,token,data,deadline,stop))
            return self.reply(200,{"completed":completed})
        except Exception:
            return self.reply(503,{"error":"Media publication failed"})
        finally:
            with lock:
                active.pop(turn,None)
if __name__=="__main__":
    ThreadingHTTPServer(("0.0.0.0",8767),Handler).serve_forever()
