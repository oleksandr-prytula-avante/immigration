# Инструкции для агентов — immigration-research

## Что это

Исследование по 193 странам ООН (маршруты цифровых кочевников, ПМЖ после номада,
гражданство, налоги, сроки, источники) + веб-панель для просмотра датасета.

Монорепозиторий на npm workspaces (Node ≥ 22):

```text
apps/client/     Angular 21        — панель (standalone, signals, zoneless)
apps/server/     NestJS 12          — API (CommonJS/TypeScript)
packages/domain/ @immigration/domain — каноническая доменная логика (plain ESM)
data/all-countries.json             — датасет из 193 стран (канонический путь!)
research/                           — research_prompt.md + immigration_research.mjs
scripts/                            — research/validate/import (node .mjs)
supabase/migrations/                — SQL-миграции
tests/                              — node:test (домен, скрипты, тема, API)
```

Подробнее — в `README.md` и вложенных `AGENTS.md` в `apps/client`, `apps/server`,
`packages/domain` (читай их при работе в этих каталогах).

## Команды (из корня репозитория)

```bash
npm install
npm run dev:server   # Nest watch на :3000/api
npm run dev:client   # Angular dev-server на :4200 (проксирует /api)
npm run build        # собрать сервер, затем клиент
npm start            # продакшен: Nest отдаёт API + собранный клиент на :3000
npm run check        # ПОЛНАЯ проверка: build + все тесты + валидация датасета
npm test             # только node-тесты (tests/)
npm run test:client  # только Angular-тесты (Vitest + jsdom)
npm run data:validate
npm run research     # нужен OPENAI_API_KEY в .env
npm run db:setup     # миграции + импорт в Supabase (нужен SUPABASE_DB_URL)
```

## Обязательная проверка

- После любых изменений: `npm run check` должен завершаться с exit 0.
  Хуки husky повторяют гейты локально: pre-commit — сборка сервера + тесты
  + валидация датасета, pre-push — полный check (активируются после
  `npm install` через скрипт `prepare`).
- `npm test` без предварительной сборки пропускает API-тесты (`tests/api.test.mjs`
  сам сообщает skip, если нет `apps/server/dist/main.js`) — это ожидаемо.
- Не ломай существующие тесты ради новых изменений; если меняешь поведение —
  обновляй тесты в том же коммите.

## Архитектура и правила

- **Домен один.** Нормализация/валидация датасета, маршруты номадов, PR- и
  CIT-ревью живут в `packages/domain` и используются сервером, скриптами и
  тестами. Не дублируй эту логику в клиенте; клиент только отображает
  нормализованные строки API и фильтрует их локально
  (`apps/client/src/app/core/filtering.ts` — порт `filter-model`, держи синхронно).
- **Датасет:** канонический путь `data/all-countries.json`. Все скрипты,
  тесты и сервер по умолчанию работают с ним. Не переименовывай без
  обновления всех ссылок (`grep -rn "data/all-countries.json"`).
- **API:** `GET /api/health`, `GET /api/countries`,
  `GET /api/countries/:country`, `POST /api/countries/preview`.
  Список отдаётся без полного поля `data`; деталь — с ним.
- **Источник данных сервера:** `DATA_SOURCE=auto|file|database` (см.
  `.env.example`). `auto` = БД при заданном `DATABASE_URL`/`SUPABASE_DB_URL`
  с fallback на файл. Секреты БД — только серверная сторона, никогда не
  отдавай их клиенту и не коммить `.env`.
- **Пути сервера** резолвятся от корня репозитория, а не от `cwd`:
  npm запускает workspace-скрипты из `apps/server`, поэтому относительные
  пути от `process.cwd()` сломаются. Используй хелперы из
  `apps/server/src/config/configuration.ts`.
- **Интерфейс двуязычный (RU/EN).** Строки — в
  `apps/client/src/app/core/i18n/translations.ts` (ключи в обеих языках,
  паритет проверяет тест), переключатель в фиксированной шапке, выбор
  хранится в localStorage. Тексты внутри датасета
  (описания, примечания, названия источников) — данные, их не переводят.
- **Палитра** — со страницы robotics-ai сайта opryavante.dev, токены в
  `apps/client/src/styles.css`: фиксированная шапка с blur, панели и поля
  без бордеров, градиенты, Inter 16px; `tests/theme.test.mjs` стережёт это
  от дрейфа.
- **GitHub Pages:** `.github/workflows/pages.yml` деплоит только клиент.
  Статического API там нет: `scripts/build-static-data.mjs` генерирует
  `assets/static-data/` (список + детали по странам, та же нормализация),
  клиент ходит относительными путями (`api/...`, `assets/...`) и при
  недоступности API падает на статику. Upload-preview без API недоступен.
  Не возвращай абсолютный `<base href="/">` — сломает подкаталог Pages.
- Не редактируй вручную: `apps/server/dist`, `apps/client/dist`,
  `apps/client/.angular`, `node_modules`, `package-lock.json` (перегенерируй
  через `npm install`). Всё это уже в `.gitignore`.

## Стиль кода

- TypeScript strict; Angular — standalone-компоненты, signals, `OnPush`,
  zoneless; Nest — модули/контроллеры/сервисы/репозитории, инъекция через
  конструктор.
- Комментарии — краткие и по делу; длинные рассуждения в коде не нужны.
- Имена и структура — как в соседнем коде; не вводи параллельных абстракций
  без необходимости.
- Форматтер не настроен специально — пиши в существующем стиле файлов.

## Скиллы для агентов

Канонические скиллы лежат в `.agents/skills/` (открытый agent-skills стандарт):
`research-country`, `angular-nest-feature`, `deploy-pages` — каждый с
`agents/openai.yaml` для Codex. `.opencode/skills` — симлинк на тот же каталог
(OpenCode), Codex читает `.agents/skills` напрямую. Не дублируй скиллы между
каталогами: правь только в `.agents/skills/`.

## Git

- Ветка по умолчанию — `main`; CI (`.github/workflows/ci.yml`) гоняет
  `npm run check`.
- Не коммить `.env`, `dist/`, `.angular/`, `node_modules/`.
- Коммиты пиши осмысленные, по-английски или по-русски — как принято в истории.
