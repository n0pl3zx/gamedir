import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
import requests

URLS = [
    "https://rss.stopgame.ru/rss_all.xml",
    "https://rss.stopgame.ru/rss_news.xml",
    "https://rss.stopgame.ru/rss_reviews.xml",
    "https://rss.stopgame.ru/rss_articles.xml",
    "https://www.igromania.ru/rss/news.rss",
    "https://www.igromania.ru/rss/articles.rss",
    "https://www.igromania.ru/rss/reviews.rss",
    "https://www.gameland.ru/rss/",
    "https://www.gamespot.ru/rss/",
    "https://www.gamezone.ru/rss/",
    "https://www.gamesworld.ru/rss/",
    "https://www.cybersport.ru/rss/",
    "https://www.esports.ru/rss/",
    "https://www.egamersworld.com/rss",
    "https://www.4pda.ru/rss/",
    "https://www.ixbt.com/rss2/games.rss",
    "https://www.overclockers.ru/rss/games.rss",
    "https://www.ferra.ru/rss/games/",
    "https://www.computeruniverse.ru/rss/games.xml",
    "https://www.glob.ru/rss/",
    "https://gameguru.ru/rss/",
    "https://www.gameszone.ru/rss/",
    "https://habr.com/ru/hub/games_industry/rss/",
    "https://habr.com/ru/hub/gamedev/rss/",
    "https://gamedev.ru/rss/",
    "https://dtf.ru/rss/",
    "https://www.playground.ru/rss/news.xml",
    "https://3dnews.ru/games/rss",
]

H = {"User-Agent": "Mozilla/5.0 (compatible; GamedirReader/1.0)"}

def check(url):
    try:
        r = requests.get(url, headers=H, timeout=12)
        if r.status_code != 200 or len(r.content) < 200:
            return (url, "http", r.status_code)
        root = ET.fromstring(r.content)
        if root.find(".//item") is None and root.find(".//entry") is None:
            return (url, "notfeed", root.tag)
        return (url, "ok", len(r.content))
    except Exception as e:
        return (url, "err", type(e).__name__)

with ThreadPoolExecutor(max_workers=8) as pool:
    results = list(pool.map(check, URLS))
for r in results:
    print(r[1], r[2], r[0])
print("GOOD:", sum(1 for r in results if r[1] == "ok"))
