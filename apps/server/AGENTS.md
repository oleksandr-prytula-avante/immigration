# Сервер (NestJS 12) — инструкции для агентов

Стек: NestJS 12, CommonJS-сборка (`tsc -p tsconfig.build.json` → `dist/`),
Express, `pg` для Postgres/Supabase, `@nestjs/config`, `@nestjs/serve-static`.

## Структура

```text
src/
  main.ts        bootstrap: префикс /api, CORS для localhost, лимит тела 25mb
  app.module.ts  модули + отдача собранного клиента, если есть dist/index.html
  config/        configuration.ts — env и резолвинг путей
  countries/     controller, service, репозитории (file/database)
  health/        GET /api/health
```

## Правила

- **Пути — от корня репозитория.** npm workspace запускает скрипты с
  `cwd = apps/server`; относительные пути от `process.cwd()` молча ломаются
  (уже был такой баг с отдачей клиента). Используй `resolveRepoRoot()` и
  `defaultClientDistPath()` из `config/configuration.ts`.
- **Источник данных:** `DATA_SOURCE=auto|file|database`.
  `auto` (по умолчанию): БД, если задан `DATABASE_URL`/`SUPABASE_DB_URL`,
  иначе файл; при ошибке БД — WARN в лог и fallback на файл.
  Файловый репозиторий кеширует по mtime; БД-репозиторий создаёт пул лениво
  и завершает его в `onModuleDestroy`.
- **Доменная логика — только из `@immigration/domain`**
  (`normalizeResults` и др.). Не пиши параллельную нормализацию в сервере.
  Пакет `type: module` (ESM); серверный CJS подхватывает его через
  `require(esm)` — импорты вида `@immigration/domain/dataset-model.js`
  должны сохранять суффикс `.js` и опираться на соседние `.d.ts`.
- **Список стран** отдаётся без поля `data` (только `CountryListRow` +
  `notes` для поиска); полное поле `data` — только в детали по имени страны.
  Имя страны в URL — `decodeURIComponent`, поиск сначала точный, потом
  регистронезависимый.
- **Preview-upload:** тело — произвольный JSON (массив или `{meta, results}`),
  валидация — доменная `normalizeResults`; ошибки домена превращаются в
  400 с исходным сообщением. Не добавляй `class-validator` DTO на preview:
  whitelist срежет произвольные поля датасета.
- Лимит тела 25mb обязателен: полный датасет — ~11 MB (см. `main.ts`,
  `bodyParser: false` + `express.json({limit})`).
- Секреты (`SUPABASE_DB_URL` и т.п.) — только env сервера; в клиентский
  бандл и ответы API они попадать не должны. `.env` не коммитить.

## Команды и проверка

```bash
npm run build:server   # из корня
npm run dev:server     # nest start --watch
npm start              # продакшен из корня (собранный dist)
npm run check          # полная проверка, включая API-интеграцию
```

`tests/api.test.mjs` поднимает собранный сервер (`dist/main.js`) на
свободном порту — после правок контроллеров/сервисов сначала пересобери.
