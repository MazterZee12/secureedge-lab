from fastapi import FastAPI

app = FastAPI(title="SecureEdge Lab API")


@app.get("/health")
def health():
    return {"status": "ok"}
