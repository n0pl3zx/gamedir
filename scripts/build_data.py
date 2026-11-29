"""Build feeds.json and articles.json from RSS/Atom sources on the internet."""

import json
import re
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

import requests
from bs4 import BeautifulSoup

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; GamedirReader/1.0)"}
MAX_ITEMS_PER_FEED = 4

EN_FEEDS = [
    ("Eurogamer", "https://www.eurogamer.net/feed/news"),
    ("Rock Paper Shotgun", "https://www.rockpapershotgun.com/feed"),
    ("Reddit", "https://www.reddit.com/r/gaming/.rss"),
    ("GamesIndustry.biz", "https://www.gamesindustry.biz/feed"),
    ("VGC", "https://www.videogameschronicle.com/feed/"),
]

FEEDS = {
    "ru": [
        ("Игромания", "https://www.igromania.ru/rss/news.rss"),
        ("Игромания: статьи", "https://www.igromania.ru/rss/articles.rss"),
        ("3DNews: игры", "https://3dnews.ru/games/rss"),
        ("DTF", "https://dtf.ru/rss/"),
        ("DTF: всё", "https://dtf.ru/rss/all/"),
        ("StopGame", "https://www.stopgame.ru/rss/news/"),
        ("StopGame: всё", "https://www.stopgame.ru/rss/all/"),
        ("StopGame: лента", "https://rss.stopgame.ru/rss_all.xml"),
        ("StopGame: новости", "https://rss.stopgame.ru/rss_news.xml"),
        ("Playground", "https://www.playground.ru/rss/news.xml"),
        ("Playground: статьи", "https://www.playground.ru/rss/articles.xml"),
        ("GameDev", "https://www.gamedev.ru/rss/"),
        ("GameDev: новости", "https://www.gamedev.ru/rss/news/"),
        ("GameDev: статьи", "https://www.gamedev.ru/rss/articles/"),
        ("Esports.ru", "https://www.esports.ru/rss/"),
        ("Gameland", "https://www.gameland.ru/rss/"),
        ("Хабр: геймдев", "https://habr.com/ru/hub/gamedev/rss/"),
        ("Хабр: индустрия игр", "https://habr.com/ru/hub/games_industry/rss/"),
    ],
    "en": EN_FEEDS,
    "de": [
        ("ComputerBase", "https://www.computerbase.de/rss/news.xml"),
        ("Eurogamer", "https://www.eurogamer.net/feed/news"),
    ],
    "fr": [
        ("JeuxVideo.com", "https://www.jeuxvideo.com/rss/rss.xml"),
        ("Eurogamer", "https://www.eurogamer.net/feed/news"),
    ],
    "it": [
        ("Everyeye", "https://www.everyeye.it/rss/"),
        ("Spaziogames", "https://www.spaziogames.it/feed"),
    ],
}
for region in ["es", "pl", "pt", "tr", "jp", "kr", "in", "xx"]:
    FEEDS[region] = EN_FEEDS

SEC_EN = [
    ("BleepingComputer", "https://www.bleepingcomputer.com/feed/", "pentest"),
    ("The Hacker News", "https://thehackernews.com/feeds/posts/default?alt=rss", "hacking"),
    ("Dark Reading", "https://www.darkreading.com/rss.xml", "pentest"),
    ("Schneier on Security", "https://www.schneier.com/feed/", "hacking"),
]
FEEDS["sec:ru"] = [
    ("Хакер", "https://www.xakep.ru/rss/", "hacking"),
    ("OpenNet", "https://www.opennet.ru/opennews/opennews_all_utf.rss", "pentest"),
]
FEEDS["sec:en"] = SEC_EN
for region in ["de", "fr", "it", "es", "pl", "pt", "tr", "jp", "kr", "in", "xx"]:
    FEEDS[f"sec:{region}"] = SEC_EN

CONTENT_TAGS = (
    "{http://purl.org/rss/1.0/modules/content/}encoded",
    "{http://contentnamespace.org/}content",
)


def local_name(tag):
    return tag.split("}")[-1].lower()


def node_text(node):
    if node is None:
        return ""
    return "".join(node.itertext()).strip()


def parse_feed(xml_bytes, source, category="games"):
    root = ET.fromstring(xml_bytes)
    entries = root.findall(".//item") or root.findall(".//entry")
    items = []
    for entry in entries[:MAX_ITEMS_PER_FEED]:
        fields = {}
        for child in entry:
            name = local_name(child.tag)
            if name in fields:
                continue
            if name == "link":
                href = child.get("href")
                if href:
                    fields["link"] = href
                elif not fields.get("link") and (child.text or "").strip():
                    fields["link"] = child.text.strip()
            elif name in ("title", "description", "pubdate", "published", "updated", "date"):
                fields[name] = node_text(child)
            elif child.tag in CONTENT_TAGS:
                fields["content"] = node_text(child)
            elif name in ("thumbnail", "image", "enclosure"):
                url = child.get("url") or child.get("src") or node_text(child)
                if url.startswith("http"):
                    fields.setdefault("thumbnail", url)
        link = fields.get("link", "")
        if not link.startswith("http"):
            continue
        content = fields.get("content", "") or fields.get("description", "")
        items.append({
            "source": source,
            "category": category,
            "title": fields.get("title", "")[:300],
            "link": link,
            "pubDate": fields.get("pubdate") or fields.get("published") or fields.get("updated") or fields.get("date", ""),
            "content": content[:20000],
            "description": fields.get("description", "")[:20000],
            "thumbnail": fields.get("thumbnail", ""),
        })
    return items


def fetch_feed(pair):
    source, url = pair[0], pair[1]
    category = pair[2] if len(pair) > 2 else "games"
    try:
        response = requests.get(url, headers=HEADERS, timeout=15)
        if response.status_code == 200:
            items = parse_feed(response.content, source, category)
            if items:
                return items
    except Exception:
        pass
    try:
        response = requests.get(
            "https://api.rss2json.com/v1/api.json",
            params={"rss_url": url, "count": MAX_ITEMS_PER_FEED},
            timeout=15,
        )
        data = response.json()
        if data.get("status") != "ok":
            return []
        return [{
            "source": source,
            "category": category,
            "title": str(item.get("title", ""))[:300],
            "link": item.get("link", ""),
            "pubDate": item.get("pubDate", ""),
            "content": str(item.get("content", ""))[:20000],
            "description": str(item.get("description", ""))[:20000],
            "thumbnail": item.get("thumbnail", "") or "",
        } for item in data.get("items", []) if str(item.get("link", "")).startswith("http")]
    except Exception:
        return []


def clean_text(html):
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "iframe", "form", "nav", "aside", "header", "footer", "button"]):
        tag.decompose()
    candidates = []
    for selector in ["article", "main", "[itemprop=articleBody]", "[class*=article-body]",
                     "[class*=articleBody]", "[class*=post-content]", "[class*=content-body]"]:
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
        response = requests.get(url, headers=HEADERS, timeout=15)
        if response.status_code != 200:
            return None
        text = clean_text(response.text)
        return text if len(text) >= 300 else None
    except Exception:
        return None


def main():
    pairs = [tuple(feed) for feeds in FEEDS.values() for feed in feeds]
    seen_pairs = set()
    unique_pairs = []
    for pair in pairs:
        if pair not in seen_pairs:
            seen_pairs.add(pair)
            unique_pairs.append(pair)

    all_items = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for result in pool.map(fetch_feed, unique_pairs):
            all_items.extend(result)

    by_region = {region: [] for region in FEEDS}
    source_region = {}
    for region, feeds in FEEDS.items():
        for feed in feeds:
            source_region.setdefault(feed[0], region)
    for item in all_items:
        region = source_region.get(item["source"])
        if region:
            by_region[region].append(item)

    now = datetime.now(timezone.utc).isoformat()
    feeds_payload = {"generatedAt": now, "regions": by_region}
    with open("feeds.json", "w", encoding="utf-8") as out:
        json.dump(feeds_payload, out, ensure_ascii=False, indent=1)

    seen_links = set()
    targets = []
    for item in all_items:
        if item["link"] not in seen_links:
            seen_links.add(item["link"])
            targets.append(item["link"])

    articles = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(fetch_article, url): url for url in targets}
        for future in as_completed(futures):
            url = futures[future]
            text = future.result()
            if text:
                articles[url] = {"text": text, "fetchedAt": now}

    with open("articles.json", "w", encoding="utf-8") as out:
        json.dump({"generatedAt": now, "articles": articles}, out, ensure_ascii=False, indent=1)

    ru_sources = len({item["source"] for item in by_region["ru"]})
    print(f"feeds: {len(unique_pairs)}, items: {len(all_items)}, RU sources: {ru_sources}, articles: {len(articles)}")


if __name__ == "__main__":
    main()
