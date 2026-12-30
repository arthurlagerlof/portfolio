import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import db
from .config import get_settings, split_list
from .sync import run_sync

log = logging.getLogger("uvicorn.error")
settings = get_settings()


async def sync_forever() -> None:
    while True:
        try:
            await asyncio.to_thread(run_sync)
        except Exception:
            log.exception("Sync failed")
        await asyncio.sleep(max(settings.sync_interval_minutes, 1) * 60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await asyncio.to_thread(db.init_db, settings.database_url)
    task = asyncio.create_task(sync_forever())
    yield
    task.cancel()


app = FastAPI(title="Portfolio projects", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=split_list(settings.allowed_origins), allow_methods=["GET"])


@app.get("/api/projects")
def projects() -> list[dict]:
    """Reads stored cards only; visitors can never trigger an LLM call."""
    return db.public_cards(settings.database_url)
