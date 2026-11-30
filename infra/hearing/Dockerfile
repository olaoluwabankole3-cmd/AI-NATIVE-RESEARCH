FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HUB_DISABLE_TELEMETRY=1 OMP_NUM_THREADS=2
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
RUN python -c "from huggingface_hub import snapshot_download; snapshot_download(repo_id='Systran/faster-whisper-base.en',local_dir='/opt/hearing-model')" && chmod -R a+rX /opt/hearing-model
COPY hearing_engine.py server.py ./
ENV HF_HUB_OFFLINE=1
RUN useradd --system --uid 10001 --create-home converge
USER 10001
EXPOSE 8766
CMD ["python","server.py"]
