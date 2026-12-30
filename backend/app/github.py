from urllib.parse import quote

import httpx

from .config import Settings


def client(settings: Settings) -> httpx.Client:
    headers = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"
    return httpx.Client(base_url="https://api.github.com", headers=headers, timeout=30, follow_redirects=True)


def list_repos(http: httpx.Client, settings: Settings) -> list[dict]:
    """Public, non-fork repositories. Raises on any error so a failed listing never removes cards."""
    url = f"/users/{quote(settings.github_username)}/repos?per_page=100&sort=created&direction=asc"
    repos = []
    while url:
        response = http.get(url)
        response.raise_for_status()
        repos += response.json()
        url = response.links.get("next", {}).get("url")
    profile_repo = settings.github_username.lower()
    return [
        repo for repo in repos
        if not repo["fork"] and not repo["private"] and repo["name"].lower() != profile_repo
    ]


def get_readme(http: httpx.Client, repo: dict) -> str | None:
    response = http.get(f"/repos/{repo['full_name']}/readme", headers={"Accept": "application/vnd.github.raw+json"})
    if response.status_code == 404:
        return None
    response.raise_for_status()
    return response.text
