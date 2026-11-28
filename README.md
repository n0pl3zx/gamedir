# Gamedir

Небольшой каталог игр на HTML, CSS и JavaScript без зависимостей.

- `index.html` — список игр и текст страниц
- `styles.css` — оформление
- `script.js` — поиск, фильтры и счётчик

Адрес на GitHub Pages: `https://n0pl3zx.github.io/gamedir/`

## Как обновлять

Внеси изменения в файлы, затем:

```bash
git add .
git commit -m "Описание изменений"
git push
```

Страница обновится сама через минуту-две.

## Как добавить игру

Скопируй блок `<li class="game">…</li>` в `index.html`, поменяй название, год, описание
и `data-platforms` (через пробел: `pc switch playstation xbox mobile`).
В афише поменяй двухбуквенную монограмму в `<span>`.
