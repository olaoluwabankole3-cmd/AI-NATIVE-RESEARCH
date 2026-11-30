"""Actual two-connection test: private worker publishes generated PCM, separate RTC subscriber receives audio."""
import asyncio
import io
import json
import math
import os
import struct
import time
import wave
from pathlib import Path
import aiohttp
from livekit import rtc

fixture=json.loads(Path("infra/testing/media-fixture.json").read_text())
secret=os.environ["CONVERGE_AI_MEDIA_SECRET"]
base="http://127.0.0.1:8767/turn/"+fixture["turn"]
headers={"Authorization":"Bearer "+secret}

def wav():
    out=io.BytesIO()
    with wave.open(out,"wb") as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(24000)
        w.writeframes(b"".join(struct.pack("<h",int(5000*math.sin(2*math.pi*440*i/24000))) for i in range(48000)))
    return out.getvalue()

async def main():
    room=rtc.Room()
    received=asyncio.Event()
    tasks=set()
    async def consume(track):
        stream=rtc.AudioStream(track)
        count=0
        try:
            async for event in stream:
                samples=event.frame.data
                if any(abs(int(s))>100 for s in samples):
                    count+=event.frame.samples_per_channel
                    if count>=4800:received.set();break
        finally:
            await stream.aclose()
    @room.on("track_subscribed")
    def subscribed(track,publication,participant):
        if participant.identity=="converge-ai-"+fixture["turn"] and track.kind==rtc.TrackKind.KIND_AUDIO:
            task=asyncio.create_task(consume(track));tasks.add(task);task.add_done_callback(tasks.discard)
    try:
        await room.connect(fixture["url"],fixture["listenerToken"],rtc.RoomOptions(auto_subscribe=True))
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=8)) as client:
            async with client.put(base,data=wav(),headers={**headers,"Content-Type":"audio/wav","X-Converge-Session":fixture["session"],"X-Converge-Deadline":str(time.time()+40)}) as r:
                assert r.status==200, "Worker rejected prepared PCM"
            async with client.post(base+"/start",json={"session":fixture["session"],"token":fixture["aiToken"],"deadline":time.time()+30},headers=headers) as r:
                assert r.status==200, "Worker rejected start"
            await asyncio.wait_for(received.wait(),timeout=20)
            print("PASS: independent RTC subscriber received non-silent audio from synthetic participant.")
            for _ in range(30):
                async with client.get(base,headers=headers) as r:
                    p=await r.json()
                    if p.get("state")=="finished" and p.get("cleanupDone"):break
                    if p.get("state")=="failed":raise RuntimeError("Media worker failed")
                await asyncio.sleep(.5)
            else:raise RuntimeError("Worker did not confirm cleanup")
            for _ in range(20):
                if not any(p.identity=="converge-ai-"+fixture["turn"] for p in room.remote_participants.values()):break
                await asyncio.sleep(.25)
            else:raise RuntimeError("Synthetic participant remained connected")
            print("PASS: worker completed and participant disconnected.")
    finally:
        for t in list(tasks):t.cancel()
        await asyncio.gather(*tasks,return_exceptions=True)
        await room.disconnect()
asyncio.run(main())
