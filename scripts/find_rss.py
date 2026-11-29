import re
import requests

SITES = [
    "https://www.stopgame.ru/", "https://dtf.ru/", "https://www.igromania.ru/",
    "https://www.playground.ru/", "https://www.gamedev.ru/", "https://3dnews.ru/games/",
]
H = {"User-Agent": "Mozilla/5.0"}
for site in SITES:
    try:
        html = requests.get(site, headers=H, timeout=15).text
        links = set(re.findall(r'href=["\']([^"\']*(?:rss|feed)[^"\']*)', html, re.I))
        print(site, len(html), sorted(links)[:20])
    except Exception as e:
        print(site, "ERR", type(e).__name__)
