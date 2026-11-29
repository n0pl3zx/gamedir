"""Fetch RSS feeds and save the full text of each article into articles.json."""

import json
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

import requests
from bs4 import BeautifulSoup

RSS_API = "https://api.rss2json.com/v1/api.json"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; GamedirReader/1.0)"}

FEEDS = [
    "https://www.igromania.ru/rss/news.rss",
    "https://3dnews.ru/news/rss",
    "https://habr.com/ru/rss/all/",
    "https://www.eurogamer.net/feed/news",
    "https://www.rockpapershotgun.com/feed",
    "https://www.reddit.com/r/gaming/.rss",
    "https://www.gamesindustry.biz/feed",
    "https://www.videogameschronicle.com/feed/",
    "https://www.computerbase.de/rss/news.xml",
    "https://www.jeuxvideo.com/rss/rss.xml",
    "https://www.everyeye.it/rss/",
    "https://www.spaziogames.it/feed",
]


def feed_items(url):
    try:
        response = requests.get(RSS_API, params={"rss_url": url, "count": 6}, timeout=25)
        data = response.json()
        if data.get("status") != "ok":
            return []
        return data.get("items", [])
    except Exception:
        return []


def clean_text(html):
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "iframe", "form", "nav", "aside", "header", "footer", "button"]):
        tag.decompose()

    candidates = []
    for selector in ["article", "main", "[itemprop=articleBody]",
                     "[class*=article-body]", "[class*=articleBody]",
                     "[class*=post-content]", "[class*=content-body]"]:
        node = soup.select_one(selector)
        if node:
            candidates.append(node.get_text("\n", strip=True))
    for node in soup.find_all(["div", "section"]):
        text = node.get_text("\n", strip=True)
        if len(text) > 200:
            candidates.append(text)

    text = max(candidates, key=len) if candidates else soup.get_text("\n", strip=True)
    return re.sub(r"\n{3,}", "\n\n", text)[:20000]


def fetch_article(url):
    try:
        response = requests.get(url, headers=HEADERS, timeout=20)
        if response.status_code != 200:
            return None
        text = clean_text(response.text)
        return text if len(text) >= 300 else None
    except Exception:
        return None


def main():
    items = []
    for feed in FEEDS:
        items.extend(feed_items(feed))

    seen = set()
    targets = []
    for item in items:
        url = item.get("link")
        if url and url not in seen:
            seen.add(url)
            targets.append(url)

    articles = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(fetch_article, url): url for url in targets}
        for future in as_completed(futures):
            url = futures[future]
            text = future.result()
            if text:
                articles[url] = {"text": text, "fetchedAt": datetime.now(timezone.utc).isoformat()}

    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "articles": articles,
    }
    with open("articles.json", "w", encoding="utf-8") as output:
        json.dump(payload, output, ensure_ascii=False, indent=1)

    print(f"feeds: {len(FEEDS)}, urls: {len(targets)}, full texts: {len(articles)}")


if __name__ == "__main__":
    main()
