from fastapi import FastAPI
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from contextlib import asynccontextmanager
from settings import redis_cache, redis_rate_limiter
from routes.home import router as home_router
from routes.cards import router as card_routers
@asynccontextmanager
async def lifespan(app:FastAPI):
    # add redis (cache + rate limiter) and db conn + table set up here

    yield
    await redis_cache.aclose()
    await redis_rate_limiter.aclose()

    return

app = FastAPI(title="Hackathon Finder",lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
SECURITY_HEADERS = {
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://api.fontshare.com; "
        "font-src https://fonts.gstatic.com https://cdn.fontshare.com; "
        "img-src 'self' data:; connect-src 'self'; "
        "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    ),
}

@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers.update(SECURITY_HEADERS)
    return response


app.include_router(home_router,prefix="/v1")
app.include_router(card_routers,prefix="/v1")
app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend")   # must be last


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(FRONTEND / "index.html")

@app.exception_handler(404)
async def not_found(request, exc):
    if "text/html" in request.headers.get("accept", ""):          # browser opening a URL
        return FileResponse(FRONTEND / "error.html", status_code=404)
    return JSONResponse({"detail": exc.detail}, status_code=404)   # fetch() / API clients
