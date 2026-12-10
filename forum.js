const categoriesEl = document.getElementById("categories");
const threadList = document.getElementById("threadList");
const threadView = document.getElementById("threadView");
const threadContent = document.getElementById("threadContent");
const newTopicForm = document.getElementById("newTopicForm");
const topicCategory = document.getElementById("topicCategory");
const forumSearch = document.getElementById("forumSearch");
const threadSort = document.getElementById("threadSort");
const stats = document.getElementById("stats");

let activeCategory = "all";
let activeThread = null;
let query = "";
let sortMode = "activity";

function renderStats(topics) {
  const replies = topics.reduce((sum, topic) => sum + topic.replies.length, 0);
  const items = [
    [topics.length, pluralForm(topics.length, "тема", "темы", "тем")],
    [replies, pluralForm(replies, "ответ", "ответа", "ответов")],
    [CATEGORIES.length - 1, pluralForm(CATEGORIES.length - 1, "раздел", "раздела", "разделов")]
  ];
  stats.innerHTML = items.map(([value, label]) => `
    <span class="stat"><span class="stat-value">${value}</span><span class="stat-label">${label}</span></span>`).join("");
}

function renderCategories(topics) {
  categoriesEl.innerHTML = CATEGORIES.map((cat) => {
    const count = cat.id === "all" ? topics.length : topics.filter((topic) => topic.category === cat.id).length;
    return `<button class="category${cat.id === activeCategory ? " is-active" : ""}" type="button" data-category="${cat.id}" aria-pressed="${cat.id === activeCategory}">${esc(cat.name)}<span class="category-count">${count}</span></button>`;
  }).join("");
}

function visibleTopics(topics) {
  const needle = query.toLocaleLowerCase("ru");
  const filtered = topics.filter((topic) => {
    if (activeCategory !== "all" && topic.category !== activeCategory) return false;
    if (!needle) return true;
    return [topic.title, topic.body, topic.author, ...topic.replies.map((r) => r.body)]
      .join(" ").toLocaleLowerCase("ru").includes(needle);
  });

  if (sortMode === "date") filtered.sort((a, b) => b.createdAt - a.createdAt);
  else if (sortMode === "replies") filtered.sort((a, b) => b.replies.length - a.replies.length);
  else filtered.sort((a, b) => lastActivity(b) - lastActivity(a));
  return filtered;
}

function renderThreads() {
  const topics = getTopics();
  renderStats(topics);
  renderCategories(topics);

  const list = visibleTopics(topics);
  threadList.innerHTML = list.length ? list.map((topic, index) => `
    <li class="thread-row" data-category="${esc(topic.category)}" style="--i:${Math.min(index, 6)}">
      <span class="thread-id">#${String(topic.id).padStart(3, "0")}</span>
      <button class="thread-open" type="button" data-id="${topic.id}">
        <h3 class="thread-title">${clean(topic.title)}</h3>
        <p class="thread-meta">${clean(topic.author)} · ${esc(categoryName(topic.category))} · ${esc(formatDate(lastActivity(topic)))}</p>
      </button>
      <span class="thread-replies">${topic.replies.length} ${topic.replies.length === 1 ? "ответ" : "ответов"}</span>
    </li>`).join("") : `<li class="empty-forum">${topics.length === 0 ? "Тем пока нет. Нажмите «Новая тема» и начните первое обсуждение." : "Ничего не найдено. Измените запрос или категорию."}</li>`;

  threadList.hidden = false;
  threadView.hidden = true;
  threadView.classList.remove("is-open");
  activeThread = null;
}

function renderThread(id) {
  const topic = getTopics().find((item) => item.id === id);
  if (!topic) return renderThreads();

  const posts = [{ author: topic.author, body: topic.body, createdAt: topic.createdAt }, ...topic.replies];
  threadContent.innerHTML = `
    <p class="meta">${esc(categoryName(topic.category))} · #${String(topic.id).padStart(3, "0")}</p>
    <h3>${clean(topic.title)}</h3>
    ${posts.map((post, index) => `
      <div class="post" style="--i:${Math.min(index, 6)}">
        <div class="post-head">
          <span class="post-author">${clean(post.author)}${index === 0 ? " · автор темы" : ""}</span>
          <span class="post-date">${esc(formatDate(post.createdAt))}</span>
        </div>
        <p>${clean(post.body)}</p>
      </div>`).join("")}`;

  activeThread = id;
  threadList.hidden = true;
  threadView.hidden = false;
  threadView.classList.remove("is-open");
  void threadView.offsetWidth;
  threadView.classList.add("is-open");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  threadView.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}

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

document.getElementById("backBtn").addEventListener("click", () => {
  history.replaceState(null, "", "forum.html");
  renderThreads();
});

document.getElementById("newTopicBtn").addEventListener("click", () => {
  newTopicForm.hidden = !newTopicForm.hidden;
  if (!newTopicForm.hidden) {
    topicCategory.value = activeCategory === "all" ? "general" : activeCategory;
    fillAuthor(document.getElementById("topicAuthor"));
    document.getElementById("topicTitle").focus();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduceMotion) {
      newTopicForm.classList.remove("is-open");
      void newTopicForm.offsetWidth;
      newTopicForm.classList.add("is-open");
    }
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
  query = "";
  forumSearch.value = "";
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

let debounce;
forumSearch.addEventListener("input", () => {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    query = forumSearch.value.trim();
    renderThreads();
  }, 150);
});

threadSort.addEventListener("change", () => {
  sortMode = threadSort.value;
  renderThreads();
});

topicCategory.innerHTML = CATEGORIES.filter((item) => item.id !== "all")
  .map((item) => `<option value="${item.id}">${esc(item.name)}</option>`).join("");
fillAuthor(document.getElementById("topicAuthor"));
fillAuthor(document.getElementById("replyAuthor"));

setupCommon();
renderThreads();

const fromUrl = Number(new URLSearchParams(location.search).get("thread"));
if (fromUrl) renderThread(fromUrl);
