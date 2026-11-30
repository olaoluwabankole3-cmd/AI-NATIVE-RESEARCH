import asyncio
import io
import time
import wave

MAX_BYTES=1440044

def pcm_frames(data):
    if not 44<len(data)<=MAX_BYTES or data[:4]!=b"RIFF" or data[8:16]!=b"WAVEfmt " or data[36:40]!=b"data" or int.from_bytes(data[4:8],"little")!=len(data)-8 or int.from_bytes(data[40:44],"little")!=len(data)-44 or (len(data)-44)%2:
        raise ValueError("Invalid PCM")
    with wave.open(io.BytesIO(data),"rb") as w:
        if (w.getnchannels(),w.getsampwidth(),w.getframerate(),w.getcomptype())!=(1,2,24000,"NONE"):
            raise ValueError("Invalid PCM format")
        frames=w.readframes(w.getnframes())
    if not frames or len(frames)>1440000:
        raise ValueError("Invalid duration")
    return [frames[i:i+960] for i in range(0,len(frames),960)]

async def publish(url,token,data,deadline,cancel):
    from livekit import rtc
    frames=pcm_frames(data)
    room=rtc.Room()
    source=None
    disconnected=asyncio.Event()
    @room.on("disconnected")
    def on_disconnect(*args):
        disconnected.set()
    @room.on("reconnecting")
    def on_reconnecting(*args):
        disconnected.set()
    def check():
        if cancel.is_set() or disconnected.is_set() or time.time()>=deadline:
            raise asyncio.CancelledError()
    try:
        check()
        await asyncio.wait_for(room.connect(url,token,options=rtc.RoomOptions(auto_subscribe=False)),timeout=8)
        check()
        source=rtc.AudioSource(24000,1,queue_size_ms=100)
        track=rtc.LocalAudioTrack.create_audio_track("Converge AI synthetic speech",source)
        await asyncio.wait_for(room.local_participant.publish_track(track,rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE)),timeout=5)
        for frame in frames:
            check()
            await asyncio.wait_for(source.capture_frame(rtc.AudioFrame(data=frame,sample_rate=24000,num_channels=1,samples_per_channel=len(frame)//2)),timeout=1)
        await asyncio.wait_for(source.wait_for_playout(),timeout=1)
        check()
        return True
    except asyncio.CancelledError:
        return False
    finally:
        if source is not None:
            source.clear_queue()
        try:
            await asyncio.wait_for(room.disconnect(),timeout=4)
        finally:
            if source is not None:
                await source.aclose()
