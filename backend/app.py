"""One local API process serves both the browser and local data."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import ai, briefing, calendar_import, db, hindsight, intake, memory


@asynccontextmanager
async def lifespan(app):
    db.init()
    yield


app = FastAPI(title="Prelude", lifespan=lifespan, version="1.0", docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])


@app.middleware("http")
async def local_request(request: Request, call_next):
    origin = request.headers.get("origin")
    expected = f"{request.url.scheme}://{request.headers.get('host')}"
    if origin and origin != expected:
        return JSONResponse({"detail": "Open Prelude directly on this device."}, status_code=403)
    length = request.headers.get("content-length") or "0"
    if not length.isascii() or not length.isdigit() or len(length) > 12:
        return JSONResponse({"detail": "Invalid request length."}, status_code=400)
    if int(length) > 240000:
        return JSONResponse({"detail": "Shorten the meeting notes."}, status_code=413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    )
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    error = exc.errors()[0]
    return JSONResponse({"detail": error["msg"].removeprefix("Value error, ")}, status_code=422)


@app.exception_handler(ai.Unavailable)
async def provider_error(request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=502)


@app.get("/api/v1/health")
def health():
    return {"ok": True, "hindsight": hindsight.enabled(), "groq": ai.configured()}


for r in [intake.router, memory.router, briefing.router, calendar_import.router]:
    app.include_router(r, prefix="/api/v1")

web = db.ROOT / "frontend" / "dist"
if web.is_dir():
    app.mount("/", StaticFiles(directory=web, html=True), name="prelude")
