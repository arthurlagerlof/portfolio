import json
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

SCHEMA = """
CREATE TABLE IF NOT EXISTS projects (
    position SERIAL,
    slug TEXT PRIMARY KEY,
    repo_id BIGINT UNIQUE,
    repo_name TEXT,
    readme_sha TEXT,
    title TEXT NOT NULL,
    description TEXT,
    development TEXT NOT NULL DEFAULT '',
    tech_stack JSONB NOT NULL DEFAULT '[]',
    links JSONB NOT NULL DEFAULT '[]',
    images JSONB NOT NULL DEFAULT '[]',
    url TEXT,
    homepage TEXT,
    ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
    removed BOOLEAN NOT NULL DEFAULT FALSE
)
"""


def connect(database_url: str) -> psycopg.Connection:
    return psycopg.connect(database_url, autocommit=True, row_factory=dict_row)


def init_db(database_url: str) -> None:
    """Creates the table and adds the hand-written cards. Existing rows are never overwritten."""
    seeds = json.loads((Path(__file__).parent / "seed_cards.json").read_text(encoding="utf-8"))
    with connect(database_url) as conn:
        conn.execute(SCHEMA)
        for card in seeds:
            conn.execute(
                """INSERT INTO projects (slug, repo_name, title, description, development, tech_stack, links, images)
                   VALUES (%(slug)s, %(repo_name)s, %(title)s, %(description)s, %(development)s, %(tech_stack)s,
                           %(links)s, %(images)s)
                   ON CONFLICT (slug) DO NOTHING""",
                {**card, **{key: Jsonb(card[key]) for key in ("tech_stack", "links", "images")}},
            )


def public_cards(database_url: str) -> list[dict]:
    with connect(database_url) as conn:
        return conn.execute(
            """SELECT slug, title, description, development, tech_stack, links, images, url, homepage, ai_generated
               FROM projects WHERE NOT removed AND description IS NOT NULL ORDER BY position"""
        ).fetchall()


def all_rows(conn: psycopg.Connection) -> list[dict]:
    return conn.execute("SELECT * FROM projects ORDER BY position").fetchall()


def insert_repo(conn: psycopg.Connection, slug: str, title: str) -> dict:
    """A new row stays hidden until it gets a description."""
    return conn.execute(
        "INSERT INTO projects (slug, title) VALUES (%s, %s) RETURNING *", (slug, title)
    ).fetchone()


def update(conn: psycopg.Connection, slug: str, **values) -> None:
    if "tech_stack" in values:
        values["tech_stack"] = Jsonb(values["tech_stack"])
    assignments = sql.SQL(", ").join(
        sql.SQL("{} = {}").format(sql.Identifier(key), sql.Placeholder(key)) for key in values
    )
    query = sql.SQL("UPDATE projects SET {} WHERE slug = {}").format(assignments, sql.Placeholder("where_slug"))
    conn.execute(query, {**values, "where_slug": slug})
