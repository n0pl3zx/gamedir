# Gamedir — форум и новости игр

Сайт на HTML, CSS и ванильном JavaScript, без сборки.

Адрес: `https://n0pl3zx.github.io/gamedir/`

## Новости

Лента собирается из открытых RSS-источников через `api.rss2json.com`:

- Eurogamer — `https://www.eurogamer.net/feed/news`
- Rock Paper Shotgun — `https://www.rockpapershotgun.com/feed`
- Reddit r/gaming — `https://www.reddit.com/r/gaming/.rss`

Запросы идут из браузера, результаты кэшируются в localStorage на 15 минут.
Есть фильтр по источнику и состояние ошибки с повтором.

## Форум

Темы, ответы и последнее имя автора хранятся в localStorage браузера.
Работает создание темы, выбор категории, просмотр темы и ответы.
Это локальный форум: разные посетители не увидят чужие темы. Общий форум
потребует серверной части или внешнего бэкенда.

## Файлы

- `index.html` — разметка
- `styles.css` — оформление
- `script.js` — новости, форум, фильтры и хранение

## Обновление

```bash
git add .
git commit -m "Описание изменений"
git push
```

GitHub Pages обновит страницу автоматически.
