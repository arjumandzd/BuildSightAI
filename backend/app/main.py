from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from .modules.acquisition.router import router
from .modules.acquisition.schemas import ScanError

app = FastAPI(title="BuildSight AI")
app.add_middleware(CORSMiddleware, allow_origins=[
    "https://localhost", "http://localhost", "capacitor://localhost",
    "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"], allow_headers=["*"])
app.include_router(router)


@app.exception_handler(ScanError)
async def scan_error(request, exc):
    return JSONResponse(exc.detail, status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    issue = exc.errors()[0]
    return await scan_error(request, ScanError("invalid_request",
                            f"{issue['loc'][-1]}: {issue['msg']}"))


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return await scan_error(request, ScanError("http_error", str(exc.detail), exc.status_code))


@app.get("/api/health")
def health():
    return {"status": "ok"}
