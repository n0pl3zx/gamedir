const FEEDS = [
  { name: "Eurogamer", url: "https://www.eurogamer.net/feed/news" },
  { name: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed" },
  { name: "Reddit", url: "https://www.reddit.com/r/gaming/.rss" }
];
const NEWS_CACHE = "gamedir.news.v1";
const NEWS_TTL = 15 * 60 * 1000;

const newsFeatured = document.getElementById("newsFeatured");
const newsList = document.getElementById("newsList");
const newsError = document.getElementById("newsError");
const newsTime = document.getElementById("newsTime");
const hotTopics = document.getElementById("hotTopics");

let news = [];
let newsSource = "all";

function imageOrEmpty(item, className) {
  const url = item.thumbnail || item.image || item.enclosure?.link || "";
  return url
    ? `<img src="${esc(url)}" alt="" loading="lazy" width="640" height="360">`
    : `<div class="${className}" aria-hidden="true"></div>`;
}

function renderNews() {
  const list = newsSource === "all" ? news : news.filter((item) => item.source === newsSource);
  if (!list.length) {
    newsFeatured.innerHTML = '<div class="loading">Для этого источника новостей пока нет материалов</div>';
    newsList.innerHTML = "";
    return;
  }

  const [first, ...rest] = list;
  newsFeatured.innerHTML = `
    <div class="featured-media">${imageOrEmpty(first, "cover-empty")}</div>
    <div class="featured-body">
      <p class="meta">${clean(first.source)} · ${esc(formatDate(first.pubDate))}</p>
      <h2>${clean(first.title)}</h2>
      <a class="cta" href="${esc(first.link)}" target="_blank" rel="noopener noreferrer">Читать новость</a>
    </div>`;
  newsFeatured.classList.remove("reveal");
  void newsFeatured.offsetWidth;
  newsFeatured.classList.add("reveal");

  newsList.innerHTML = rest.slice(0, 8).map((item, index) => `
    <li class="news-item" style="--i:${Math.min(index, 6)}">
      <a class="news-link" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">
        ${imageOrEmpty(item, "thumb-empty")}
        <div>
          <h3>${clean(item.title)}</h3>
          <p class="meta">${clean(item.source)} · ${esc(formatDate(item.pubDate))}</p>
        </div>
      </a>
    </li>`).join("");
}

function renderHotTopics() {
  const top = [...getTopics()].sort((a, b) => lastActivity(b) - lastActivity(a)).slice(0, 3);
  hotTopics.innerHTML = top.length
    ? top.map((topic) => `
      <a class="hot-topic" href="forum.html?thread=${topic.id}">
        ${clean(topic.title)}<span>${topic.replies.length}</span>
      </a>`).join("")
    : '<p class="hot-empty">Тем пока нет — станьте первым.</p>';
}

async function fetchFeed(feed) {
  const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.url)}&count=5`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (data.status !== "ok") throw new Error(data.message || "Плохой ответ ленты");
    return (data.items || []).map((item) => ({ ...item, source: feed.name }));
  } finally {
    clearTimeout(timer);
  }
}

async function fetchNews() {
  const items = [];
  for (const feed of FEEDS) {
    try {
      items.push(...await fetchFeed(feed));
    } catch {
      /* одна лента не ломает страницу */
    }
  }
  if (!items.length) throw new Error("Нет доступных лент");
  return items;
}

async function loadNews(force = false) {
  const cached = readJSON(NEWS_CACHE);
  const fresh = cached && Date.now() - cached.savedAt < NEWS_TTL && cached.items?.length;
  if (fresh && !force) {
    news = cached.items;
  } else {
    newsFeatured.innerHTML = '<div class="loading">Подбираем актуальную новость…</div>';
    try {
      news = await fetchNews();
      writeJSON(NEWS_CACHE, { savedAt: Date.now(), items: news });
    } catch {
      newsError.hidden = false;
      newsTime.textContent = "Лента недоступна";
      newsFeatured.innerHTML = '<div class="loading">Новости не загрузились</div>';
      newsList.innerHTML = "";
      return;
    }
  }

  const seen = new Set();
  news = news.filter((item) => {
    const key = item.title?.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

  newsError.hidden = true;
  newsTime.textContent = `Обновлено ${timeFmt.format(new Date())}`;
  renderNews();
}

document.querySelectorAll(".chip[data-source]").forEach((button) => {
  button.addEventListener("click", () => {
    newsSource = button.dataset.source;
    document.querySelectorAll(".chip[data-source]").forEach((chip) => {
      const active = chip === button;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    });
    renderNews();
  });
});

document.getElementById("newsRetry").addEventListener("click", () => loadNews(true));

setupCommon();
renderHotTopics();
loadNews();
