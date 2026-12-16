# Общий форум через Firebase (один раз)

Сайт работает на GitHub Pages — это только статика. Данные общего форума
живут в Firebase (бесплатный тариф Spark), пароли хранит Firebase Auth:
их хэши лежат на сервере Google, из исходников сайта их не расшифровать.

## Шаги

1. Открой <https://console.firebase.google.com> и создай проект
   (Google Analytics можно отключить).
2. В проекте включи **Authentication → Sign-in method → Email/Password**.
3. Включи **Firestore Database** (Start in production mode, регион выбери любой).
4. В Firestore открой **Rules** и вставь правила ниже, опубликуй:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /threads/{threadId} {
      allow read: if true;
      allow create: if request.auth != null
        && request.resource.data.authorId == request.auth.uid
        && request.resource.data.title is string
        && request.resource.data.title.size() > 0
        && request.resource.data.title.size() <= 200
        && request.resource.data.body is string
        && request.resource.data.body.size() > 0
        && request.resource.data.body.size() <= 4000
        && request.resource.data.category in ['general', 'games', 'guides'];
      allow update: if request.auth != null
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['replies'])
        && request.resource.data.replies.size() == resource.data.replies.size() + 1
        && request.resource.data.replies[request.resource.data.replies.size() - 1].authorId == request.auth.uid;
      allow delete: if false;
    }
  }
}
```

5. В настройках проекта (**Project settings → Your apps → Web app `</>`**)
   скопируй `apiKey`, `authDomain`, `projectId` и `appId`.
6. Вставь их в `firebase-config.js` вместо пустых строк, закоммить и запушь.
   Этот файл можно коммитить как есть: ключ веб-приложения — не пароль,
   доступы ограничивают правила Firestore выше.

После этого на странице форума появятся вход и регистрация:
новые темы публикуются сразу для всех, а локальное хранилище остаётся
только кэшем для главной страницы.
