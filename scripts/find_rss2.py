import re
import requests
H = {"User-Agent": "Mozilla/5.0"}
for site in ["https://www.playground.ru/about/rss/", "https://www.esports.ru/rss/", "https://rss.stopgame.ru/"]:
    try:
        html = requests.get(site, headers=H, timeout=15).text
        links = set(re.findall(r'href=["\']([^"\']*(?:rss|xml|feed)[^"\']*)', html, re.I))
        print(site, len(html), sorted(links)[:30])
    except Exception as e:
        print(site, "ERR", type(e).__name__)
