"""Keeps the cards in step with GitHub. The LLM is only called when a README is new or has changed."""
import hashlib
import logging
import sys
from contextlib import contextmanager

import psycopg

from . import db, github, llm
from .config import Settings, get_settings, split_list

log = logging.getLogger("uvicorn.error")

LOCK_ID = 7_215_001


@contextmanager
def sync_lock(database_url: str):
    """Stops two processes from summarizing the same change. Transaction-level, so it works with Neon's pooler."""
    conn = psycopg.connect(database_url)
    try:
        yield conn.execute("SELECT pg_try_advisory_xact_lock(%s)", (LOCK_ID,)).fetchone()[0]
    finally:
        conn.close()


def find_row(rows: list[dict], repo: dict, current_ids: set[int]) -> dict | None:
    name = repo["name"].lower()
    for row in rows:
        if row["repo_id"] == repo["id"]:
            return row
    for row in rows:
        if row["repo_id"] not in current_ids and (row["repo_name"] or "").lower() == name:
            return row
    for row in rows:
        if row["repo_name"] is None and row["slug"] == name:
            return row
    return None


def sync_repo(
    conn, http, settings: Settings, repo: dict, row: dict | None, slugs: set[str], regenerate: bool
) -> None:
    links = {
        "repo_id": repo["id"],
        "repo_name": repo["name"],
        "url": repo["html_url"],
        "homepage": repo.get("homepage") or None,
    }
    if row:
        # A repository recreated under the same name is a new one.
        if row["repo_id"] not in (None, repo["id"]):
            links["readme_sha"] = row["readme_sha"] = None
        db.update(conn, row["slug"], removed=False, **links)

    readme = github.get_readme(http, repo)
    if not readme or not readme.strip():
        return
    readme_sha = hashlib.sha256(readme.encode()).hexdigest()
    rewrite = bool(regenerate and row and row["ai_generated"])
    if row and row["readme_sha"] == readme_sha and not rewrite:
        return

    existing = None
    if row and row["description"] is not None and not rewrite:
        existing = {key: row[key] for key in ("title", "description", "development", "tech_stack")}
    log.info("README of %s is new or changed, asking the LLM", repo["name"])
    review = llm.review_card(settings, repo, readme, existing)

    if not row:
        slug = repo["name"].lower()
        if slug in slugs:
            slug = f"{slug}-{repo['id']}"
        slugs.add(slug)
        row = db.insert_repo(conn, slug, repo["name"])

    changes = {**links, "readme_sha": readme_sha}
    if review and review.card and not (existing and review.card_is_sufficient):
        changes |= review.card.model_dump()
        changes["ai_generated"] = True
        if existing:
            changes["title"] = existing["title"]
    db.update(conn, row["slug"], **changes)


def run_sync(regenerate: bool = False) -> None:
    """regenerate rewrites the AI-written cards even if their READMEs are unchanged."""
    settings = get_settings()
    db.init_db(settings.database_url)
    with sync_lock(settings.database_url) as locked:
        if not locked:
            log.info("Another sync is running, skipping")
            return
        with github.client(settings) as http, db.connect(settings.database_url) as conn:
            excluded = {name.lower() for name in split_list(settings.excluded_repos)}
            repos = [repo for repo in github.list_repos(http, settings) if repo["name"].lower() not in excluded]
            rows = db.all_rows(conn)
            slugs = {row["slug"] for row in rows}
            current_ids = {repo["id"] for repo in repos}
            matched = set()
            for repo in repos:
                row = find_row(rows, repo, current_ids)
                if row:
                    matched.add(row["slug"])
                try:
                    sync_repo(conn, http, settings, repo, row, slugs, regenerate)
                except Exception:
                    # The README hash is not saved, so the next sync retries this repository.
                    log.exception("Could not sync %s", repo["name"])
            for row in rows:
                if row["repo_name"] and row["slug"] not in matched and not row["removed"]:
                    if row["repo_name"].lower() in excluded and not row["ai_generated"]:
                        continue
                    log.info("Repository %s is gone or excluded, hiding its card", row["repo_name"])
                    db.update(conn, row["slug"], removed=True, readme_sha=None)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    log = logging.getLogger(__name__)
    run_sync(regenerate="--regenerate" in sys.argv)
