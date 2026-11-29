const newsSection = document.getElementById("security-news");
const newsFeatured = document.getElementById("newsFeatured");
const newsList = document.getElementById("newsList");
const newsError = document.getElementById("newsError");
const newsTime = document.getElementById("newsTime");
const newsFilters = document.getElementById("newsFilters");
const regionSelect = document.getElementById("regionSelect");
const regionNote = document.getElementById("regionNote");
const reader = document.getElementById("reader");
const readerContent = document.getElementById("readerContent");
const footerSources = document.getElementById("footerSources");
const newsLayout = document.querySelector(".news-layout");
const codedForum = document.getElementById("codedForum");
const codedThreadList = document.getElementById("codedThreadList");
const codedThreadView = document.getElementById("codedThreadView");
const codedThreadContent = document.getElementById("codedThreadContent");
const codedTopicForm = document.getElementById("codedTopicForm");

const CODED_FORUM_KEY = "gamedir.coded.forum.v1";
const TAB_TEXT = {
  pentest: ["coded:pentest · безопасность", "Pentest и хакинг. Источники выбираются автоматически по стране — при необходимости их можно заменить вручную."],
  news: ["coded:news · игры", "Игровые новости внутри coded. Регион определяется автоматически, но его можно заменить вручную."],
  forum: ["coded:forum · обсуждения", "Темы и ответы хранятся только в этом браузере."]
};

let tab = "pentest";
let items = [];
let currentList = [];
let category = "all";
let region = "en";
let fullTexts = {};
let articlesPromise = null;
let openLink = null;
let feedRegions = null;
let feedDataPromise = null;
let activeThread = null;

function imageOrEmpty(item, className) {
  const url = item.thumbnail || item.image || item.enclosure?.link || "";
  return url
    ? `<img src="${esc(url)}" alt="" loading="lazy" width="640" height="360">`
    : `<div class="${className}" aria-hidden="true"></div>`;
}

function loadFeedData() {
  if (!feedDataPromise) {
    feedDataPromise = fetch("feeds.json?v=2", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : { regions: {} })
      .then((data) => {
        feedRegions = data.regions || {};
        return feedRegions;
      })
      .catch(() => ({}));
  }
  return feedDataPromise;
}

function loadFullTexts() {
  if (!articlesPromise) {
    articlesPromise = fetch("articles.json?v=1", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : { articles: {} })
      .then((data) => {
        fullTexts = data.articles || {};
        return fullTexts;
      })
      .catch(() => ({}));
  }
  return articlesPromise;
}

function buildFilters() {
  const names = ["Все", "Пентест", "Хакинг"];
  newsFilters.innerHTML = `<details class="sources-more"><summary>coded: темы</summary><div class="sources-grid">${names.map((name) => {
    const value = name === "Все" ? "all" : name === "Пентест" ? "pentest" : "hacking";
    const active = value === category;
    return `<button class="chip${active ? " is-active" : ""}" type="button" data-category="${value}" aria-pressed="${active}">${name}</button>`;
  }).join("")}</div></details>`;
}

function renderNews() {
  currentList = tab === "pentest" && category !== "all"
    ? items.filter((item) => item.category === category)
    : items;
  if (!currentList.length) {
    newsFeatured.innerHTML = '<div class="loading">В этой теме пока нет материалов</div>';
    newsList.innerHTML = "";
    return;
  }

  const first = currentList[0];
  newsFeatured.innerHTML = `
    <div class="featured-media">${imageOrEmpty(first, "cover-empty")}</div>
    <div class="featured-body">
      <p class="meta">${clean(first.source)} · ${esc(formatDate(first.pubDate))}</p>
      <h2>${clean(first.title)}</h2>
      <button class="cta" type="button" data-index="0">Читать здесь</button>
    </div>`;
  newsFeatured.classList.remove("reveal");
  void newsFeatured.offsetWidth;
  newsFeatured.classList.add("reveal");

  newsList.innerHTML = currentList.slice(1, 9).map((item, index) => `
    <li class="news-item" style="--i:${Math.min(index, 6)}">
      <button class="news-link" type="button" data-index="${index + 1}">
        ${imageOrEmpty(item, "thumb-empty")}
        <span>
          <span class="news-title">${clean(item.title)}</span>
          <span class="meta">${clean(item.source)} · ${esc(formatDate(item.pubDate))}</span>
        </span>
      </button>
    </li>`).join("");
}

async function applyFullText(item) {
  await loadFullTexts();
  if (reader.hidden || openLink !== item.link) return;
  const entry = fullTexts[item.link];
  if (!entry?.text) return;
  const target = document.getElementById("readerText");
  const badge = document.getElementById("readerBadge");
  if (target) target.innerHTML = sanitize(entry.text);
  if (badge) badge.textContent = "Полный текст";
}

function openReader(index) {
  const item = currentList[index];
  if (!item) return;
  openLink = item.link;
  const text = sanitize(item.content || item.description || "");
  readerContent.innerHTML = `
    <p class="meta">${clean(item.source)} · ${esc(formatDate(item.pubDate))} · <span class="reader-badge" id="readerBadge">Выдержка из ленты</span></p>
    <h2>${clean(item.title)}</h2>
    ${imageOrEmpty(item, "cover-empty")}
    <div class="reader-text" id="readerText">${text || "<p>В ленте нет текста — откройте оригинал по ссылке ниже.</p>"}</div>
    <a class="cta" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">Открыть оригинал</a>`;
  newsLayout.hidden = true;
  newsFilters.hidden = true;
  reader.hidden = false;
  applyFullText(item);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  reader.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}

function closeReader() {
  openLink = null;
  reader.hidden = true;
  newsLayout.hidden = false;
  newsFilters.hidden = tab !== "pentest";
}

async function loadNews(force = false) {
  const key = `gamedir.coded.v2::${tab}::${region}`;
  const cached = readJSON(key);
  const fresh = cached && Date.now() - cached.savedAt < 15 * 60 * 1000 && cached.items?.length;
  if (fresh && !force) {
    items = cached.items;
  } else {
    newsFeatured.innerHTML = '<div class="loading">Подбираем актуальную новость…</div>';
    try {
      const regions = await loadFeedData();
      items = tab === "news"
        ? (regions[region] || regions.en || [])
        : (regions[`sec:${region}`] || regions["sec:en"] || []);
      if (!items.length) throw new Error("Нет лент");
      writeJSON(key, { savedAt: Date.now(), items });
    } catch {
      newsError.hidden = false;
      newsTime.textContent = "coded: лента недоступна";
      newsFeatured.innerHTML = '<div class="loading">Новости не загрузились</div>';
      newsList.innerHTML = "";
      return;
    }
  }

  const seen = new Set();
  items = items.filter((item) => {
    const keyLink = `${item.source}|${item.link}`;
    if (!item.link || seen.has(keyLink)) return false;
    seen.add(keyLink);
    return true;
  }).sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

  const sources = new Set(items.map((item) => item.source));
  regionNote.textContent = `coded: ${REGION_LABELS[region]} · ${sources.size} ${pluralForm(sources.size, "источник", "источника", "источников")}`;
  footerSources.textContent = `coded: ${sources.size} ${pluralForm(sources.size, "источник", "источника", "источников")} · обновляются скриптом`;
  newsError.hidden = true;
  newsTime.textContent = `Обновлено ${timeFmt.format(new Date())}`;
  renderNews();
}

function getCodedTopics() {
  const stored = readJSON(CODED_FORUM_KEY);
  return Array.isArray(stored) ? stored : [];
}

function saveCodedTopics(topics) {
  writeJSON(CODED_FORUM_KEY, topics);
}

function renderCodedThreads() {
  const topics = getCodedTopics().sort((a, b) => (b.replies.at(-1)?.createdAt || b.createdAt) - (a.replies.at(-1)?.createdAt || a.createdAt));
  codedThreadList.innerHTML = topics.length ? topics.map((topic, index) => `
    <li class="thread-row" style="--i:${Math.min(index, 6)}">
      <span class="thread-id">#${String(topic.id).padStart(3, "0")}</span>
      <button class="thread-open" type="button" data-id="${topic.id}">
        <h3 class="thread-title">${clean(topic.title)}</h3>
        <p class="thread-meta">${clean(topic.author)} · ${esc(formatDate(topic.createdAt))}</p>
      </button>
      <span class="thread-replies">${topic.replies.length}</span>
    </li>`).join("") : '<li class="loading">coded: тем пока нет</li>';
  codedThreadList.hidden = false;
  codedThreadView.hidden = true;
  activeThread = null;
}

function openCodedThread(id) {
  const topic = getCodedTopics().find((item) => item.id === id);
  if (!topic) return renderCodedThreads();
  const posts = [{ author: topic.author, body: topic.body, createdAt: topic.createdAt }, ...topic.replies];
  codedThreadContent.innerHTML = `
    <p class="meta">coded:thread · #${String(topic.id).padStart(3, "0")}</p>
    <h3>${clean(topic.title)}</h3>
    ${posts.map((post, index) => `
      <div class="post" style="--i:${Math.min(index, 6)}">
        <div class="post-head"><span class="post-author">${clean(post.author)}</span><span class="post-date">${esc(formatDate(post.createdAt))}</span></div>
        <p>${clean(post.body)}</p>
      </div>`).join("")}`;
  activeThread = id;
  codedThreadList.hidden = true;
  codedThreadView.hidden = false;
}

function setTab(next) {
  tab = next;
  const [eyebrow, lead] = TAB_TEXT[next];
  document.querySelector(".eyebrow").textContent = eyebrow;
  document.querySelector(".lead").textContent = lead;
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.tab === next);
  });
  newsSection.hidden = next === "forum";
  codedForum.hidden = next !== "forum";
  closeReader();
  newsFilters.hidden = next !== "pentest";
  document.querySelector(".news-region").hidden = next === "forum";
  if (next === "forum") renderCodedThreads();
  else loadNews();
}

newsFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  category = button.dataset.category;
  newsFilters.querySelectorAll(".chip").forEach((chip) => {
    const active = chip === button;
    chip.classList.toggle("is-active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
  renderNews();
});

newsFeatured.addEventListener("click", (event) => {
  const button = event.target.closest("[data-index]");
  if (button) openReader(Number(button.dataset.index));
});

newsList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-index]");
  if (button) openReader(Number(button.dataset.index));
});

document.getElementById("readerBack").addEventListener("click", closeReader);
document.getElementById("newsRetry").addEventListener("click", () => loadNews(true));

regionSelect.addEventListener("change", async () => {
  const choice = regionSelect.value;
  region = choice === "auto" ? await detectRegion() : choice;
  regionNote.textContent = choice === "auto" ? "coded: определяем регион…" : `coded: ${REGION_LABELS[region]}`;
  category = "all";
  items = [];
  closeReader();
  await loadNews(true);
  buildFilters();
});

document.querySelectorAll("[data-tab]").forEach((button) => {
  button.addEventListener("click", () => setTab(button.dataset.tab));
});

codedThreadList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (button) openCodedThread(Number(button.dataset.id));
});

document.getElementById("codedBackBtn").addEventListener("click", renderCodedThreads);
document.getElementById("codedNewTopicBtn").addEventListener("click", () => {
  codedTopicForm.hidden = !codedTopicForm.hidden;
  if (!codedTopicForm.hidden) {
    fillAuthor(document.getElementById("codedTopicAuthor"));
    document.getElementById("codedTopicTitle").focus();
  }
});
document.getElementById("codedCancelTopic").addEventListener("click", () => { codedTopicForm.hidden = true; });

codedTopicForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.getElementById("codedTopicTitle").value.trim();
  const author = document.getElementById("codedTopicAuthor").value.trim();
  const body = document.getElementById("codedTopicBody").value.trim();
  if (!title || !author || !body) return;
  const topics = getCodedTopics();
  const id = topics.reduce((max, topic) => Math.max(max, topic.id), 0) + 1;
  topics.push({ id, title, author, body, createdAt: Date.now(), replies: [] });
  saveCodedTopics(topics);
  rememberAuthor(author);
  codedTopicForm.reset();
  codedTopicForm.hidden = true;
  renderCodedThreads();
});

document.getElementById("codedReplyForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (activeThread === null) return;
  const author = document.getElementById("codedReplyAuthor").value.trim();
  const body = document.getElementById("codedReplyBody").value.trim();
  if (!author || !body) return;
  const topics = getCodedTopics();
  const topic = topics.find((item) => item.id === activeThread);
  if (!topic) return;
  topic.replies.push({ author, body, createdAt: Date.now() });
  saveCodedTopics(topics);
  rememberAuthor(author);
  document.getElementById("codedReplyBody").value = "";
  openCodedThread(activeThread);
});

setupCommon();
loadFeedData();
loadFullTexts();
fillAuthor(document.getElementById("codedTopicAuthor"));
fillAuthor(document.getElementById("codedReplyAuthor"));
buildFilters();

(async () => {
  region = await detectRegion();
  await loadNews();
})();
