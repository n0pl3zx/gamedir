const FEEDS = [
  { name: "Eurogamer", url: "https://www.eurogamer.net/feed/news" },
  { name: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed" },
  { name: "Reddit", url: "https://www.reddit.com/r/gaming/.rss" }
];
const NEWS_CACHE = "gamedir.news.v1";
const NEWS_TTL = 15 * 60 * 1000;
const FORUM_KEY = "gamedir.forum.v1";
const AUTHOR_KEY = "gamedir.author";

const CATEGORIES = [
  { id: "all", name: "Все темы" },
  { id: "general", name: "Общая беседа" },
  { id: "games", name: "Обсуждения игр" },
  { id: "guides", name: "Гайды и советы" }
];

const newsFeatured = document.getElementById("newsFeatured");
const newsList = document.getElementById("newsList");
const newsError = document.getElementById("newsError");
const newsTime = document.getElementById("newsTime");
const hotTopics = document.getElementById("hotTopics");
const categoriesEl = document.getElementById("categories");
const threadList = document.getElementById("threadList");
const threadView = document.getElementById("threadView");
const threadContent = document.getElementById("threadContent");
const newTopicForm = document.getElementById("newTopicForm");
const topicCategory = document.getElementById("topicCategory");

const dateFmt = new Intl.DateTimeFormat("ru", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
});

let news = [];
let newsSource = "all";
let activeCategory = "all";
let activeThread = null;

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

function decode(value) {
  const node = document.createElement("textarea");
  node.innerHTML = String(value ?? "");
  return node.value;
}

function clean(value) {
  return esc(decode(value));
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateFmt.format(date);
}

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* приватный режим или переполненное хранилище */
  }
}

/* --- Новости --- */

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

  newsList.innerHTML = rest.slice(0, 8).map((item) => `
    <li class="news-item">
      <a class="news-link" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">
        ${imageOrEmpty(item, "thumb-empty")}
        <div>
          <h3>${clean(item.title)}</h3>
          <p class="meta">${clean(item.source)} · ${esc(formatDate(item.pubDate))}</p>
        </div>
      </a>
    </li>`).join("");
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
      /* одна лента не должна ломать всю страницу */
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
  newsTime.textContent = `Обновлено ${new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" }).format(new Date())}`;
  renderNews();
}

/* --- Форум --- */

function seedTopics() {
  const now = Date.now();
  return [
    {
      id: 1, title: "Какая игра зацепила вас на этих выходных?", category: "general",
      author: "Артур", body: "Ищу что-то новое после долгого перерыва. Расскажите, во что играли последнее время и почему не смогли оторваться.",
      createdAt: now - 86400000, replies: [{ author: "Мила", body: "Celeste — короткая, но очень плотная. Прошла за два вечера и сразу захотелось начать заново.", createdAt: now - 7200000 }]
    },
    {
      id: 2, title: "Обсуждаем инди-хиты: что стоит попробовать?", category: "games",
      author: "Никита", body: "Хочу собрать список инди-игр, в которых есть что открыть. Пишите названия и пару слов о том, чем они цепляют.",
      createdAt: now - 172800000, replies: []
    },
    {
      id: 3, title: "Настройки графики: как добиться плавности?", category: "guides",
      author: "Олег", body: "Поделитесь рабочими настройками для слабого ПК. Интересно, что реально помогает, а что только ухудшает картинку.",
      createdAt: now - 259200000, replies: []
    }
  ];
}

function getTopics() {
  const stored = readJSON(FORUM_KEY);
  if (Array.isArray(stored)) return stored;
  const seeded = seedTopics();
  writeJSON(FORUM_KEY, seeded);
  return seeded;
}

function saveTopics(topics) {
  writeJSON(FORUM_KEY, topics);
}

function categoryName(id) {
  return CATEGORIES.find((item) => item.id === id)?.name || "Без категории";
}

function renderCategories(topics) {
  categoriesEl.innerHTML = CATEGORIES.map((cat) => {
    const count = cat.id === "all" ? topics.length : topics.filter((topic) => topic.category === cat.id).length;
    return `<button class="category${cat.id === activeCategory ? " is-active" : ""}" type="button" data-category="${cat.id}" aria-pressed="${cat.id === activeCategory}">${esc(cat.name)}<span class="category-count">${count}</span></button>`;
  }).join("");
}

function renderHotTopics(topics) {
  const top = [...topics].sort((a, b) => (b.replies.at(-1)?.createdAt || b.createdAt) - (a.replies.at(-1)?.createdAt || a.createdAt)).slice(0, 3);
  hotTopics.innerHTML = top.map((topic) => `
    <button class="hot-topic" type="button" data-id="${topic.id}">
      ${clean(topic.title)}<span>${topic.replies.length}</span>
    </button>`).join("");
}

function renderThreads() {
  const topics = getTopics();
  renderCategories(topics);
  renderHotTopics(topics);
  const list = activeCategory === "all" ? topics : topics.filter((topic) => topic.category === activeCategory);
  const sorted = [...list].sort((a, b) => (b.replies.at(-1)?.createdAt || b.createdAt) - (a.replies.at(-1)?.createdAt || a.createdAt));

  threadList.innerHTML = sorted.length ? sorted.map((topic) => `
    <li class="thread-row">
      <span class="thread-id">#${String(topic.id).padStart(3, "0")}</span>
      <button class="thread-open" type="button" data-id="${topic.id}">
        <h3 class="thread-title">${esc(topic.title)}</h3>
        <p class="thread-meta">${esc(topic.author)} · ${esc(categoryName(topic.category))} · ${esc(formatDate(topic.createdAt))}</p>
      </button>
      <span class="thread-replies">${topic.replies.length} ${topic.replies.length === 1 ? "ответ" : "ответов"}</span>
    </li>`).join("") : '<li class="loading">В этой категории пока нет тем</li>';

  threadList.hidden = false;
  threadView.hidden = true;
  activeThread = null;
}

function renderThread(id) {
  const topic = getTopics().find((item) => item.id === id);
  if (!topic) return renderThreads();

  const posts = [{ author: topic.author, body: topic.body, createdAt: topic.createdAt }, ...topic.replies];
  threadContent.innerHTML = `
    <p class="meta">${esc(categoryName(topic.category))} · #${String(topic.id).padStart(3, "0")}</p>
    <h3>${esc(topic.title)}</h3>
    ${posts.map((post, index) => `
      <div class="post">
        <div class="post-head">
          <span class="post-author">${esc(post.author)}${index === 0 ? " · автор темы" : ""}</span>
          <span class="post-date">${esc(formatDate(post.createdAt))}</span>
        </div>
        <p>${esc(post.body)}</p>
      </div>`).join("")}`;

  activeThread = id;
  threadList.hidden = true;
  threadView.hidden = false;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  threadView.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}

function fillAuthor(input) {
  const saved = readJSON(AUTHOR_KEY);
  if (typeof saved === "string" && saved) input.value = saved;
}

function rememberAuthor(value) {
  if (value) writeJSON(AUTHOR_KEY, value);
}

/* --- События --- */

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

hotTopics.addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (button) renderThread(Number(button.dataset.id));
});

categoriesEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  renderThreads();
});

threadList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (button) renderThread(Number(button.dataset.id));
});

document.getElementById("backBtn").addEventListener("click", renderThreads);

document.getElementById("newTopicBtn").addEventListener("click", () => {
  newTopicForm.hidden = !newTopicForm.hidden;
  if (!newTopicForm.hidden) {
    topicCategory.value = activeCategory === "all" ? "general" : activeCategory;
    fillAuthor(document.getElementById("topicAuthor"));
    document.getElementById("topicTitle").focus();
  }
});

document.getElementById("cancelTopic").addEventListener("click", () => {
  newTopicForm.hidden = true;
});

newTopicForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.getElementById("topicTitle").value.trim();
  const body = document.getElementById("topicBody").value.trim();
  const author = document.getElementById("topicAuthor").value.trim();
  if (!title || !body || !author) return;

  const topics = getTopics();
  const id = topics.reduce((max, topic) => Math.max(max, topic.id), 0) + 1;
  topics.push({ id, title, category: topicCategory.value, author, body, createdAt: Date.now(), replies: [] });
  saveTopics(topics);
  rememberAuthor(author);
  newTopicForm.reset();
  newTopicForm.hidden = true;
  activeCategory = "all";
  renderThreads();
});

document.getElementById("replyForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (activeThread === null) return;
  const author = document.getElementById("replyAuthor").value.trim();
  const body = document.getElementById("replyBody").value.trim();
  if (!author || !body) return;

  const topics = getTopics();
  const topic = topics.find((item) => item.id === activeThread);
  if (!topic) return;
  topic.replies.push({ author, body, createdAt: Date.now() });
  saveTopics(topics);
  rememberAuthor(author);
  document.getElementById("replyBody").value = "";
  renderThread(activeThread);
});

topicCategory.innerHTML = CATEGORIES.filter((item) => item.id !== "all")
  .map((item) => `<option value="${item.id}">${esc(item.name)}</option>`).join("");
fillAuthor(document.getElementById("topicAuthor"));
fillAuthor(document.getElementById("replyAuthor"));
document.getElementById("year").textContent = new Date().getFullYear();

renderThreads();
loadNews();
