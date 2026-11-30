FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY server.py publisher.py ./
RUN useradd --system --uid 10001 --create-home converge
USER 10001
EXPOSE 8767
CMD ["python","server.py"]
