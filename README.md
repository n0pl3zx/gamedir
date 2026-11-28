# Gamedir

Игровой сайт на HTML, CSS и ванильном JavaScript, без сборки.

- `index.html` — новости (`https://n0pl3zx.github.io/gamedir/`)
- `forum.html` — отдельная страница форума (`https://n0pl3zx.github.io/gamedir/forum.html`)
- `favicon.svg` — иконка во вкладке браузера
- `common.js` — общие функции и хранилище
- `news.js` — лента новостей
- `forum.js` — темы, категории, поиск и ответы
- `styles.css` — оформление и анимации

## Новости

Лента собирается из открытых RSS-источников через `api.rss2json.com`:

- Eurogamer — `https://www.eurogamer.net/feed/news`
- Rock Paper Shotgun — `https://www.rockpapershotgun.com/feed`
- Reddit r/gaming — `https://www.reddit.com/r/gaming/.rss`

Результаты кэшируются в localStorage на 15 минут. Есть фильтр по источнику
и повтор запроса при ошибке.

## Форум

Темы, ответы и имя автора хранятся в localStorage этого браузера. Работает
создание темы, ответы, категории, поиск и сортировка. Ссылка вида
`forum.html?thread=1` открывает нужную тему сразу.

Это локальный форум: разные посетители не видят чужие темы. Для общего форума
потребуется сервер или внешний бэкенд.

## Анимации

Плавное появление блоков при загрузке, ступенчатый вывод списков, открытие темы,
нажатия кнопок и полоса прогресса прокрутки. Всё выключается через
`prefers-reduced-motion`.

## Обновление

```bash
git add .
git commit -m "Описание изменений"
git push
```

GitHub Pages обновит страницы автоматически.
