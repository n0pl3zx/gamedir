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
let remoteDb = null;
let remoteAuth = null;
let currentUser = null;

function threadLabel(id) {
  const text = String(id);
  return text.length > 6 ? text.slice(0, 6) : text.padStart(3, "0");
}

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
      <span class="thread-id">#${threadLabel(topic.id)}</span>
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

function renderThread(id, opts = {}) {
  const topic = getTopics().find((item) => String(item.id) === String(id));
  if (!topic) return renderThreads();

  const posts = [{ author: topic.author, body: topic.body, createdAt: topic.createdAt }, ...topic.replies];
  threadContent.innerHTML = `
    <p class="meta">${esc(categoryName(topic.category))} · #${threadLabel(topic.id)}</p>
    <h3>${clean(topic.title)}</h3>
    ${posts.map((post, index) => `
      <div class="post" style="--i:${Math.min(index, 6)}">
        <div class="post-head">
          <span class="post-author">${clean(post.author)}${index === 0 ? " · автор темы" : ""}</span>
          <span class="post-date">${esc(formatDate(post.createdAt))}</span>
        </div>
        <p>${clean(post.body)}</p>
      </div>`).join("")}`;

  activeThread = topic.id;
  threadList.hidden = true;
  threadView.hidden = false;
  threadView.classList.remove("is-open");
  void threadView.offsetWidth;
  threadView.classList.add("is-open");
  if (!opts.keepScroll) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    threadView.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }
}

categoriesEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  renderThreads();
});

threadList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (button) renderThread(button.dataset.id);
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

newTopicForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = document.getElementById("topicTitle").value.trim();
  const body = document.getElementById("topicBody").value.trim();
  const author = displayAuthor(document.getElementById("topicAuthor").value.trim());
  if (!title || !body || !author) return;

  if (remoteAuth) {
    if (!currentUser) {
      setAuthStatus("Войдите или создайте аккаунт, чтобы опубликовать тему.");
      return;
    }
    try {
      await remoteDb.collection("threads").add({
        title,
        body,
        category: topicCategory.value,
        author,
        authorId: currentUser.uid,
        createdAt: Date.now(),
        replies: []
      });
    } catch (error) {
      setAuthStatus(authErrorText(error));
      return;
    }
    rememberAuthor(author);
  } else {
    const topics = getTopics();
    const id = topics.reduce((max, topic) => {
      const numeric = Number(topic.id);
      return Number.isFinite(numeric) ? Math.max(max, numeric) : max;
    }, 0) + 1;
    topics.push({ id, title, category: topicCategory.value, author, body, createdAt: Date.now(), replies: [] });
    saveTopics(topics);
    rememberAuthor(author);
  }
  newTopicForm.reset();
  newTopicForm.hidden = true;
  activeCategory = "all";
  query = "";
  forumSearch.value = "";
  renderThreads();
});

document.getElementById("replyForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (activeThread === null) return;
  const author = displayAuthor(document.getElementById("replyAuthor").value.trim());
  const body = document.getElementById("replyBody").value.trim();
  if (!author || !body) return;

  if (remoteAuth) {
    if (!currentUser) {
      setAuthStatus("Войдите или создайте аккаунт, чтобы ответить.");
      return;
    }
    try {
      await remoteDb.collection("threads").doc(String(activeThread)).update({
        replies: firebase.firestore.FieldValue.arrayUnion({
          author,
          authorId: currentUser.uid,
          body,
          createdAt: Date.now()
        })
      });
    } catch (error) {
      setAuthStatus(authErrorText(error));
      return;
    }
    rememberAuthor(author);
    document.getElementById("replyBody").value = "";
    return;
  }

  const topics = getTopics();
  const topic = topics.find((item) => String(item.id) === String(activeThread));
  if (!topic) return;
  topic.replies.push({ author, body, createdAt: Date.now() });
  saveTopics(topics);
  rememberAuthor(author);
  document.getElementById("replyBody").value = "";
  renderThread(activeThread, { keepScroll: true });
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

const authStatusEl = document.getElementById("authStatus");
const forumModeNote = document.getElementById("forumModeNote");

function setAuthStatus(text) {
  if (authStatusEl) authStatusEl.textContent = text;
}

function displayAuthor(fallback) {
  return currentUser?.displayName || fallback || "";
}

function authErrorText(error) {
  const messages = {
    "auth/invalid-email": "Проверьте email",
    "auth/user-not-found": "Такого аккаунта нет. Создайте новый",
    "auth/wrong-password": "Неверный пароль",
    "auth/invalid-credential": "Неверный email или пароль",
    "auth/email-already-in-use": "Аккаунт с таким email уже есть. Войдите",
    "auth/weak-password": "Пароль должен быть от 6 символов",
    "auth/too-many-requests": "Слишком много попыток. Подождите и попробуйте ещё"
  };
  return messages[error?.code] || "Не получилось выполнить действие. Попробуйте ещё раз";
}

function loadFirebaseScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(src));
    document.head.appendChild(script);
  });
}

function firebaseConfigured() {
  const cfg = window.GAMEDIR_FIREBASE_CONFIG;
  return Boolean(cfg?.apiKey && cfg?.projectId && cfg?.appId);
}

async function initRemoteForum() {
  if (!firebaseConfigured()) {
    document.getElementById("loginForm").hidden = true;
    document.getElementById("registerForm").hidden = true;
    setAuthStatus("Общий форум не включён: пока темы хранятся только в этом браузере.");
    return;
  }
  try {
    const base = "https://www.gstatic.com/firebasejs/10.12.5/";
    await loadFirebaseScript(base + "firebase-app-compat.js");
    await loadFirebaseScript(base + "firebase-auth-compat.js");
    await loadFirebaseScript(base + "firebase-firestore-compat.js");
    if (!firebase.apps.length) firebase.initializeApp(window.GAMEDIR_FIREBASE_CONFIG);
    remoteAuth = firebase.auth();
    remoteDb = firebase.firestore();
  } catch {
    remoteAuth = null;
    remoteDb = null;
    document.getElementById("loginForm").hidden = true;
    document.getElementById("registerForm").hidden = true;
    setAuthStatus("Не удалось подключиться к общему форуму. Пока работает локальный режим.");
    return;
  }

  if (forumModeNote) forumModeNote.textContent = "Темы видят все посетители. Публикация — после входа";

  remoteAuth.onAuthStateChanged((user) => {
    currentUser = user;
    const logged = Boolean(user);
    document.getElementById("loginForm").hidden = logged;
    document.getElementById("registerForm").hidden = logged;
    document.getElementById("authUser").hidden = !logged;
    if (logged) {
      const name = user.displayName || user.email || "";
      document.getElementById("authUserName").textContent = `Вы вошли как ${name}`;
      setAuthStatus("Можно публиковать темы и отвечать.");
      if (user.displayName) {
        rememberAuthor(user.displayName);
        const topicAuthor = document.getElementById("topicAuthor");
        if (topicAuthor) topicAuthor.value = user.displayName;
        const replyAuthor = document.getElementById("replyAuthor");
        if (replyAuthor) replyAuthor.value = user.displayName;
      }
    } else {
      setAuthStatus("Войдите или создайте аккаунт, чтобы публиковать. Просмотр тем — без входа.");
    }
  });

  remoteDb.collection("threads").onSnapshot((snapshot) => {
    const topics = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    const remoteIds = new Set(topics.map((topic) => String(topic.id)));
    const localOnly = getTopics().filter((topic) => !remoteIds.has(String(topic.id)));
    saveTopics([...topics, ...localOnly]);
    if (activeThread === null) renderThreads();
    else renderThread(activeThread, { keepScroll: true });
  }, () => {
    setAuthStatus("Не удалось загрузить общие темы. Показан локальный кэш.");
  });

  document.getElementById("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await remoteAuth.signInWithEmailAndPassword(
        document.getElementById("loginEmail").value.trim(),
        document.getElementById("loginPassword").value
      );
      event.target.reset();
    } catch (error) {
      setAuthStatus(authErrorText(error));
    }
  });

  document.getElementById("registerForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = document.getElementById("registerName").value.trim();
    if (!name) return;
    try {
      const credential = await remoteAuth.createUserWithEmailAndPassword(
        document.getElementById("registerEmail").value.trim(),
        document.getElementById("registerPassword").value
      );
      await credential.user.updateProfile({ displayName: name });
      rememberAuthor(name);
      setAuthStatus(`Аккаунт создан: ${name}`);
      event.target.reset();
    } catch (error) {
      setAuthStatus(authErrorText(error));
    }
  });

  document.getElementById("logoutBtn").addEventListener("click", async () => {
    await remoteAuth.signOut();
  });
}

setupCommon();
renderThreads();
initRemoteForum();

const fromUrl = new URLSearchParams(location.search).get("thread");
if (fromUrl) renderThread(fromUrl);
