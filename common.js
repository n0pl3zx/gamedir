const FORUM_KEY = "gamedir.forum.v1";
const AUTHOR_KEY = "gamedir.author";

const CATEGORIES = [
  { id: "all", name: "Все темы" },
  { id: "general", name: "Общая беседа" },
  { id: "games", name: "Обсуждения игр" },
  { id: "guides", name: "Гайды и советы" }
];

const dateFmt = new Intl.DateTimeFormat("ru", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
});
const timeFmt = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });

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

function pluralForm(n, one, few, many) {
  if (n % 10 === 1 && n % 100 !== 11) return one;
  if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) return few;
  return many;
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
    /* хранилище недоступно */
  }
}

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

function lastActivity(topic) {
  return topic.replies.at(-1)?.createdAt || topic.createdAt;
}

function fillAuthor(input) {
  const saved = readJSON(AUTHOR_KEY);
  if (typeof saved === "string" && saved) input.value = saved;
}

function rememberAuthor(value) {
  if (value) writeJSON(AUTHOR_KEY, value);
}

function setupCommon() {
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const bar = document.getElementById("scrollProgress");
  if (!bar) return;
  let queued = false;
  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    bar.style.transform = `scaleX(${ratio})`;
    queued = false;
  };
  window.addEventListener("scroll", () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  }, { passive: true });
  update();
}
