"""Private synthetic participant worker; prepared PCM stays in RAM only."""
import asyncio
import hmac
import io
import os
import time
import uuid
import wave
from aiohttp import web
from livekit import rtc

SECRET=os.environ.get("CONVERGE_AI_MEDIA_SECRET","")
URL=os.environ.get("CONVERGE_LIVEKIT_URL","")
if len(SECRET)<32 or not URL.startswith(("ws://","wss://")):
    raise RuntimeError("Configure private worker secret and fixed media URL.")
JOBS={}
MAX_BYTES=1440044
MAX_JOBS=8

def valid_id(value):
    try: return str(uuid.UUID(value))==value
    except (ValueError,TypeError,AttributeError): return False

def pcm(data):
    if not 44<len(data)<=MAX_BYTES or data[:4]!=b"RIFF" or data[8:16]!=b"WAVEfmt " or data[36:40]!=b"data":
        raise ValueError("Invalid WAV")
    with wave.open(io.BytesIO(data),"rb") as f:
        if (f.getnchannels(),f.getsampwidth(),f.getframerate(),f.getcomptype())!=(1,2,24000,"NONE") or not 0<f.getnframes()<=720000:
            raise ValueError("Invalid PCM format")
        raw=f.readframes(f.getnframes())
        if len(raw)!=f.getnframes()*2 or len(raw)!=len(data)-44:
            raise ValueError("Truncated PCM")
        return raw

@web.middleware
async def auth(request,handler):
    if not hmac.compare_digest(request.headers.get("Authorization","").encode(),("Bearer "+SECRET).encode()):
        return web.json_response({"error":"Unauthorized"},status=401)
    return await handler(request)

async def play(job,token,deadline):
    room=rtc.Room()
    source=None
    try:
        async def publish():
            nonlocal source
            await room.connect(URL,token,rtc.RoomOptions(auto_subscribe=False))
            source=rtc.AudioSource(24000,1,queue_size_ms=100)
            track=rtc.LocalAudioTrack.create_audio_track("Converge synthetic speech",source)
            await room.local_participant.publish_track(track,rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE))
            job["state"]="speaking"
            raw=job.pop("pcm")
            for offset in range(0,len(raw),960):
                chunk=raw[offset:offset+960]
                frame=rtc.AudioFrame(data=chunk,sample_rate=24000,num_channels=1,samples_per_channel=len(chunk)//2)
                await source.capture_frame(frame)
            await source.wait_for_playout()
        await asyncio.wait_for(publish(),timeout=max(0.01,deadline-time.time()))
        job["state"]="finished"
    except asyncio.CancelledError:
        job["state"]="cancelled"
        raise
    except Exception:
        job["state"]="failed"
    finally:
        job.pop("pcm",None)
        if source:
            source.clear_queue()
        disconnected=False
        try:
            await asyncio.wait_for(room.disconnect(),timeout=3)
            disconnected=True
        except Exception: pass
        if source:
            try: await source.aclose()
            except Exception: pass
        job["cleanup_done"]=disconnected

def prune():
    for key,j in list(JOBS.items()):
        if j["state"]=="ready" and j["deadline"]<=time.time():
            j.pop("pcm",None);j["state"]="expired"
        if j["deadline"]+120<time.time() and (not j.get("task") or j["task"].done()):
            JOBS.pop(key,None)

async def prepare(request):
    prune()
    key=request.match_info["turn"]
    session=request.headers.get("X-Converge-Session","")
    if not valid_id(key) or not valid_id(session):
        return web.json_response({"error":"Invalid identity"},status=400)
    if key in JOBS or len(JOBS)>=256 or sum(j["state"] in ("ready","connecting","speaking") for j in JOBS.values())>=MAX_JOBS:
        return web.json_response({"error":"Busy or duplicate"},status=409)
    try:
        data=await request.read()
        audio=pcm(data)
        deadline=float(request.headers.get("X-Converge-Deadline","0"))
        if not time.time()<deadline<=time.time()+50: raise ValueError("Invalid deadline")
    except (ValueError,TypeError,wave.Error,EOFError):
        return web.json_response({"error":"Invalid audio"},status=400)
    if key in JOBS or sum(j["state"] in ("ready","connecting","speaking") for j in JOBS.values())>=MAX_JOBS:
        return web.json_response({"error":"Busy or duplicate"},status=409)
    JOBS[key]={"session":session,"pcm":audio,"deadline":deadline,"state":"ready"}
    return web.json_response({"state":"ready"})

async def start(request):
    prune()
    key=request.match_info["turn"];job=JOBS.get(key)
    if not job or job["state"]!="ready" or job["deadline"]<=time.time():
        return web.json_response({"error":"Prepared turn unavailable"},status=409)
    try:
        p=await request.json()
        deadline=float(p["deadline"])
        token=p["token"]
        # App signs token; worker never accepts a caller-selected server URL.
        if p["session"]!=job["session"] or not isinstance(token,str) or len(token)>4096 or not time.time()<deadline<=time.time()+36:
            raise ValueError("Invalid start")
    except (ValueError,TypeError,KeyError):
        return web.json_response({"error":"Invalid start"},status=400)
    if job["state"]!="ready" or job["deadline"]<=time.time():
        return web.json_response({"error":"Prepared turn unavailable"},status=409)
    job["deadline"]=deadline;job["state"]="connecting"
    job["task"]=asyncio.create_task(play(job,token,deadline))
    return web.json_response({"state":"connecting"})

async def stop(request):
    key=request.match_info["turn"];job=JOBS.get(key)
    if job:
        task=job.get("task")
        if task and not task.done():
            if job["state"] in ("connecting","speaking"): task.cancel()
            try: await asyncio.wait_for(asyncio.shield(task),timeout=5)
            except (asyncio.CancelledError,asyncio.TimeoutError): pass
        job.pop("pcm",None)
        if job["state"] not in ("finished","failed"):job["state"]="cancelled"
        return web.json_response({"state":job["state"],"cleanupDone":not task or bool(task.done() and job.get("cleanup_done"))})
    # Tombstone prevents cancellation-before-prepare race.
    if valid_id(key) and len(JOBS)<256: JOBS[key]={"state":"cancelled","deadline":time.time()+120}
    return web.json_response({"state":"cancelled","cleanupDone":True})

async def status(request):
    prune()
    job=JOBS.get(request.match_info["turn"])
    return web.json_response({"state":job["state"] if job else "missing","cleanupDone":bool(job and job.get("cleanup_done"))})

async def cleanup(app):
    async def loop():
        while True:
            await asyncio.sleep(5);prune()
    task=asyncio.create_task(loop())
    yield
    task.cancel()
    jobs=[j["task"] for j in JOBS.values() if j.get("task") and not j["task"].done()]
    for t in jobs:t.cancel()
    await asyncio.gather(task,*jobs,return_exceptions=True)

app=web.Application(middlewares=[auth],client_max_size=MAX_BYTES+4096)
app.add_routes([web.put("/turn/{turn}",prepare),web.post("/turn/{turn}/start",start),web.delete("/turn/{turn}",stop),web.get("/turn/{turn}",status)])
app.cleanup_ctx.append(cleanup)
if __name__=="__main__":
    web.run_app(app,host="127.0.0.1",port=8767,access_log=None)
