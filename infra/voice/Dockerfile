FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HOME=/opt/voice-cache HF_HUB_DISABLE_TELEMETRY=1 OMP_NUM_THREADS=2
RUN apt-get update && apt-get install -y --no-install-recommends espeak-ng libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch==2.8.0 && pip install -r requirements.txt
COPY voice_engine.py server.py ./
RUN mkdir -p /opt/voice-cache && python -c "from kokoro import KPipeline; from voice_engine import VoiceEngine; VoiceEngine(lambda lang: KPipeline(lang_code=lang, device='cpu')).warm()" && chmod -R a+rX /opt/voice-cache
ENV HF_HUB_OFFLINE=1
RUN useradd --system --uid 10001 --create-home converge
USER 10001
EXPOSE 8765
CMD ["python","server.py"]
