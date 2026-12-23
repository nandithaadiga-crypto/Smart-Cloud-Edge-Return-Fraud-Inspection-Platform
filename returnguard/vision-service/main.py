"""
ReturnGuard Vision Service — main.py
FastAPI application with lifespan context manager, CORS, structured logging.
"""
import logging
from contextlib import asynccontextmanager

import structlog
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import inspect as inspect_router
from services.redis_service import RedisService

# ---------------------------------------------------------------------------
# Structlog configuration
# ---------------------------------------------------------------------------
structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.dev.ConsoleRenderer(),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
    logger_factory=structlog.PrintLoggerFactory(),
)

logger = structlog.get_logger(__name__)

# ---------------------------------------------------------------------------
# Redis singleton shared across the application
# ---------------------------------------------------------------------------
redis_service = RedisService()


# ---------------------------------------------------------------------------
# Lifespan — startup / shutdown
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("vision_service.startup", message="Connecting to Redis …")
    await redis_service.connect()
    app.state.redis = redis_service
    logger.info("vision_service.startup", message="Redis connected — service ready")
    yield
    logger.info("vision_service.shutdown", message="Closing Redis connection …")
    await redis_service.disconnect()
    logger.info("vision_service.shutdown", message="Goodbye")


# ---------------------------------------------------------------------------
# Application factory
# ---------------------------------------------------------------------------
app = FastAPI(
    title="ReturnGuard Vision Service",
    description="Computer Vision Inspection microservice for return fraud detection",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS — allow all origins in dev; tighten in production via env
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
app.include_router(inspect_router.router)


@app.get("/healthz", tags=["health"])
async def health():
    return {"status": "ok", "service": "vision"}


# ---------------------------------------------------------------------------
# Entry-point (for local dev without docker)
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
