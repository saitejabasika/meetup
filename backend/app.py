"""React and FastAPI share one origin on the desktop and on Vercel."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import ai, briefing, calendar_import, db, guest, hindsight, intake, memory, runtime


@asynccontextmanager
async def lifespan(app):
    db.init()
    yield


app = FastAPI(title="Prelude", lifespan=lifespan, version="1.1", docs_url=None, redoc_url=None)
web = db.ROOT / "frontend" / "dist"


@app.middleware("http")
async def workspace_request(request: Request, call_next):
    hosted = runtime.hosted()
    if hosted and not guest.public_request(request):
        if not runtime.password_ready():
            return JSONResponse(
                {"detail": "Configure PRELUDE_PASSWORD before opening this workspace."},
                status_code=503,
                headers={"Cache-Control": "no-store"},
            )
        if not runtime.authenticated(request):
            return JSONResponse(
                {"detail": "Sign in as prelude to open this private workspace."},
                status_code=401,
                headers={"WWW-Authenticate": 'Basic realm="Prelude"', "Cache-Control": "no-store"},
            )
    origin = request.headers.get("origin")
    scheme = "https" if hosted else request.url.scheme
    expected = f"{scheme}://{request.headers.get('host')}"
    if (origin and origin != expected) or (
        hosted and request.method not in {"GET", "HEAD"} and not origin
    ):
        return JSONResponse({"detail": "Open Prelude directly on this site."}, status_code=403)
    length = request.headers.get("content-length") or "0"
    if not length.isascii() or not length.isdigit() or len(length) > 12:
        return JSONResponse({"detail": "Invalid request length."}, status_code=400)
    if int(length) > 240000:
        return JSONResponse({"detail": "Shorten the meeting notes."}, status_code=413)
    if request.url.path in guest.PUBLIC_ACTIONS and (request.query_params or await request.body()):
        return JSONResponse({"detail": "Guest actions take no input."}, status_code=400)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    )
    if hosted or request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.add_middleware(TrustedHostMiddleware, allowed_hosts=runtime.hosts(), www_redirect=False)


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    error = exc.errors()[0]
    return JSONResponse({"detail": error["msg"].removeprefix("Value error, ")}, status_code=422)


@app.exception_handler(ai.Unavailable)
async def provider_error(request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=502)


@app.get("/api/v1/health")
def health():
    info = {"ok": True, "hindsight": hindsight.enabled(), "groq": ai.configured()}
    if runtime.hosted():
        with db.database() as conn:
            conn.execute("SELECT 1 FROM contacts LIMIT 1")
        info["hosted"] = True
    return info


for r in [intake.router, memory.router, briefing.router, calendar_import.router, guest.router]:
    app.include_router(r, prefix="/api/v1")


@app.get("/")
def home():
    if runtime.hosted():
        return RedirectResponse("/demo", status_code=307)
    return interface()


@app.get("/workspace")
@app.get("/demo")
def interface():
    if not (web / "index.html").is_file():
        return JSONResponse(
            {"detail": "Build the Prelude frontend before opening the app."}, status_code=503
        )
    return FileResponse(web / "index.html")


if web.is_dir():
    app.mount("/", StaticFiles(directory=web, html=True), name="prelude")
