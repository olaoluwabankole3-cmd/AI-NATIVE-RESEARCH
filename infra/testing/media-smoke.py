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
    directory = os.environ.get("CONVERGE_TEST_SPEECH_DIR")
    payload = (Path(directory) / "publish.wav").read_bytes() if directory else wav()
    keys = ["listenerToken", "secondListenerToken"] if directory else ["listenerToken"]
    rooms = [rtc.Room() for _ in keys]
    recordings = [bytearray() for _ in keys]
    received = [asyncio.Event() for _ in keys]
    tasks = []
    ai = "converge-ai-" + fixture["turn"]

    async def consume(track, index):
        stream = rtc.AudioStream(track, sample_rate=16000, num_channels=1)
        count = 0
        try:
            async for event in stream:
                samples = event.frame.data
                if directory:
                    recordings[index].extend(bytes(samples))
                if any(abs(int(s)) > 100 for s in samples):
                    count += event.frame.samples_per_channel
                    if count >= 4800:
                        received[index].set()
        finally:
            await stream.aclose()

    def watch(room, index):
        @room.on("track_subscribed")
        def subscribed(track, publication, participant):
            if participant.identity == ai and track.kind == rtc.TrackKind.KIND_AUDIO:
                tasks.append(asyncio.create_task(consume(track, index)))

    try:
        for index, (room, key) in enumerate(zip(rooms, keys)):
            watch(room, index)
            await room.connect(fixture["url"], fixture[key], rtc.RoomOptions(auto_subscribe=True))
        assert len({r.local_participant.identity for r in rooms}) == len(keys)
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=8)) as client:
            async with client.put(base,data=payload,headers={**headers,"Content-Type":"audio/wav","X-Converge-Session":fixture["session"],"X-Converge-Deadline":str(time.time()+40)}) as r:
                assert r.status==200, "Worker rejected prepared PCM"
            async with client.post(base+"/start",json={"session":fixture["session"],"token":fixture["aiToken"],"deadline":time.time()+30},headers=headers) as r:
                assert r.status==200, "Worker rejected start"
            await asyncio.wait_for(asyncio.gather(*(event.wait() for event in received)), timeout=20)
            print("PASS: independent RTC subscriber received non-silent audio from synthetic participant.")
            for _ in range(30):
                async with client.get(base,headers=headers) as r:
                    p=await r.json()
                    if p.get("state")=="finished" and p.get("cleanupDone"):break
                    if p.get("state")=="failed":raise RuntimeError("Media worker failed")
                await asyncio.sleep(.5)
            else:raise RuntimeError("Worker did not confirm cleanup")
            for _ in range(20):
                if all(ai not in r.remote_participants for r in rooms):break
                await asyncio.sleep(.25)
            else:raise RuntimeError("Synthetic participant remained connected")
            print("PASS: worker completed and participant disconnected.")
    finally:
        await asyncio.gather(*(r.disconnect() for r in rooms))
        for task in tasks:
            if not task.done():
                task.cancel()
        results = await asyncio.gather(*tasks, return_exceptions=True)
        for result in results:
            if isinstance(result, Exception):
                raise result
    if directory:
        for index, recording in enumerate(recordings, 1):
            with wave.open(str(Path(directory) / f"listener-{index}.wav"), "wb") as output:
                output.setparams((1, 2, 16000, 0, "NONE", ""))
                output.writeframes(recording)


asyncio.run(main())
