const FORUM_KEY = "gamedir.forum.v2";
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

function getTopics() {
  const stored = readJSON(FORUM_KEY);
  return Array.isArray(stored) ? stored : [];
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

const REGION_LABELS = {
  ru: "Россия", en: "США и Великобритания", de: "Германия",
  fr: "Франция", it: "Италия", es: "Испания (англоязычные ленты)",
  pl: "Польша (англоязычные ленты)", pt: "Бразилия (англоязычные ленты)",
  tr: "Турция (англоязычные ленты)", jp: "Япония (англоязычные ленты)",
  kr: "Корея (англоязычные ленты)", in: "Индия (англоязычные ленты)",
  xx: "Другие страны"
};

const COUNTRY_REGION = {
  RU: "ru", BY: "ru", KZ: "ru", UA: "ru", AM: "ru", KG: "ru",
  DE: "de", AT: "de", CH: "de", LI: "de",
  FR: "fr", BE: "fr", LU: "fr",
  IT: "it", SM: "it",
  ES: "es", MX: "es", AR: "es", CL: "es", CO: "es",
  PL: "pl", BR: "pt", PT: "pt", TR: "tr", JP: "jp", KR: "kr", IN: "in",
  US: "en", GB: "en", CA: "en", AU: "en", NZ: "en", IE: "en"
};

async function detectRegion() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const data = await (await fetch("https://ipwho.is/", { signal: controller.signal, cache: "no-store" })).json();
    clearTimeout(timer);
    if (data.country_code) return COUNTRY_REGION[data.country_code] || "en";
  } catch {
    /* определяем по языку браузера */
  }
  const lang = (navigator.language || "en").slice(0, 2).toLowerCase();
  if (["ru", "uk", "be"].includes(lang)) return "ru";
  if (lang === "de") return "de";
  if (lang === "fr") return "fr";
  if (lang === "it") return "it";
  if (["es", "ca"].includes(lang)) return "es";
  if (lang === "pl") return "pl";
  if (["pt", "br"].includes(lang)) return "pt";
  if (lang === "tr") return "tr";
  if (lang === "ja") return "jp";
  if (lang === "ko") return "kr";
  if (lang === "hi") return "in";
  return "en";
}

const ALLOWED_TAGS = new Set([
  "P", "BR", "H2", "H3", "H4", "UL", "OL", "LI", "STRONG", "B", "EM", "I",
  "A", "IMG", "BLOCKQUOTE", "FIGURE", "FIGCAPTION", "SPAN", "DIV"
]);

function sanitize(html) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,form,input,button,svg,nav,footer").forEach((node) => node.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    if (["H2", "H3", "H4"].includes(el.tagName)) {
      const paragraph = doc.createElement("p");
      const strong = doc.createElement("strong");
      strong.innerHTML = el.innerHTML;
      paragraph.appendChild(strong);
      el.replaceWith(paragraph);
      return;
    }
    if (!ALLOWED_TAGS.has(el.tagName)) {
      el.replaceWith(...el.childNodes);
      return;
    }
    [...el.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || ["style", "class", "id"].includes(name)) {
        el.removeAttribute(attr.name);
        return;
      }
      if ((name === "href" || name === "src") && !/^https?:\/\//i.test(attr.value)) {
        el.removeAttribute(attr.name);
      }
    });
    if (el.tagName === "A") {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
    }
    if (el.tagName === "IMG") {
      el.setAttribute("loading", "lazy");
      el.removeAttribute("width");
      el.removeAttribute("height");
    }
  });
  return doc.body.innerHTML;
}

function setupReveal() {
  const items = document.querySelectorAll(".rise");
  if (!items.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    items.forEach((item) => item.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.15 });
  items.forEach((item) => observer.observe(item));
}

function setupLoader() {
  const loader = document.getElementById("loader");
  const mark = document.getElementById("loaderMark");
  if (!loader || !mark) return;

  const SESSION_KEY = "gamedir.loader.shown";
  let alreadyShown = false;
  try {
    alreadyShown = sessionStorage.getItem(SESSION_KEY) === "1";
    if (!alreadyShown) sessionStorage.setItem(SESSION_KEY, "1");
  } catch { /* приватный режим */ }

  if (alreadyShown) {
    loader.classList.add("is-hidden");
    loader.remove();
    return;
  }

  document.body.classList.add("is-loading");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMotion ? 0 : ms));
  let appReady = false;
  let done = false;

  async function runSequence() {
    const slash = mark.querySelector(".lm-slash");
    const letter = mark.querySelector(".lm-letter");
    const name = mark.querySelector(".lm-name");
    const target = document.querySelector(".brand");

    await sleep(500);
    slash.classList.add("is-erased");
    letter.classList.add("is-erased");
    await sleep(250);
    const word = "gamedir";
    name.textContent = "";
    for (let i = 1; i <= word.length; i += 1) {
      name.textContent = word.slice(0, i);
      await sleep(80);
    }
    await sleep(250);

    if (!target) {
      loader.classList.add("is-hidden");
      return;
    }

    const markRect = mark.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const clone = mark.cloneNode(true);
    clone.className = "loader-mark loader-fly";
    clone.style.position = "fixed";
    clone.style.left = `${markRect.left}px`;
    clone.style.top = `${markRect.top}px`;
    clone.style.margin = "0";
    clone.style.zIndex = "10000";
    document.body.appendChild(clone);
    mark.style.visibility = "hidden";
    loader.classList.add("is-fading");

    const dx = targetRect.left - markRect.left;
    const dy = targetRect.top - markRect.top;
    const scale = Math.max(0.4, Math.min(1.5, targetRect.height / Math.max(1, markRect.height)));

    try {
      await clone.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          { transform: `translate(${dx}px,${dy}px) scale(${scale})`, opacity: 1 }
        ],
        { duration: reduceMotion ? 1 : 600, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
      ).finished;
    } catch { /* ignore */ }

    document.body.classList.remove("is-loading");
    clone.remove();
    loader.classList.add("is-hidden");
  }

  async function finish() {
    if (done) return;
    done = true;
    await runSequence();
    document.body.classList.remove("is-loading");
    setTimeout(() => loader.remove(), 350);
  }

  document.addEventListener("appReady", () => { appReady = true; finish(); }, { once: true });
  window.addEventListener("load", () => { appReady = appReady || true; finish(); }, { once: true });
  document.fonts.ready.then(() => {}).catch(() => {});
  setTimeout(finish, 5000);
}

function setupScheme() {
  const button = document.getElementById("schemeBtn");
  if (!button) return;
  const sync = (scheme) => {
    const dark = scheme === "dark";
    button.setAttribute("aria-pressed", String(dark));
    button.setAttribute("aria-label", dark ? "Светлая тема" : "Тёмная тема");
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", dark ? "#101110" : "#f3f3ef");
  };
  sync(document.documentElement.dataset.scheme || "light");
  button.addEventListener("click", () => {
    const next = document.documentElement.dataset.scheme === "dark" ? "light" : "dark";
    document.documentElement.dataset.scheme = next;
    try { localStorage.setItem("gamedir.scheme", next); } catch { /* приватный режим */ }
    sync(next);
  });
}

function setupGlass() {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const selector = ".panel, .news-featured, .news-list, .thread-list, .reader, .thread-view, .updates-panel, .about, .region-box";
  let frame = 0;
  let surface = null;
  let point = null;
  document.addEventListener("pointermove", (event) => {
    const target = event.target.closest(selector);
    if (!target) return;
    surface = target;
    point = { x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!surface || !point) return;
      const rect = surface.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      surface.style.setProperty("--mx", `${Math.round(((point.x - rect.left) / rect.width) * 100)}%`);
      surface.style.setProperty("--my", `${Math.round(((point.y - rect.top) / rect.height) * 100)}%`);
    });
  }, { passive: true });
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
  setupReveal();
  setupScheme();
  setupGlass();
  setupLoader();
}
