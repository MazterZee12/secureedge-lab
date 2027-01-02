FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY device_simulator.py .
RUN useradd --create-home appuser
USER appuser
CMD ["python", "device_simulator.py"]
