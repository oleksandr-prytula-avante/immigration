# Клиент (Angular 21) — инструкции для агентов

Стек: standalone-компоненты, signals, `ChangeDetectionStrategy.OnPush`,
zoneless (`provideZonelessChangeDetection`), `provideHttpClient(withFetch())`.
Сборка — `@angular/build:application`, результат в `dist/client/browser`
(этот путь ждёт сервер для отдачи статики — не меняй без правки сервера).

## Структура

```text
src/app/
  core/       countries-api.service, models, filtering, format, url-state
  features/   dashboard (страница), filter-panel, country-table, country-details
  shared/     status-pill, sourced-value
src/styles.css  глобальные стили и палитра
```

## Правила

- **Весь пользовательский интерфейс — на русском.** Подписи, опции фильтров,
  заголовки секций в деталях, статусные сообщения, aria-labels, `<title>`.
  Денежный формат — `ru-RU` (NBSP-разделители!), периоды — с русской
  плюрализацией (`formatYears`, `pluralRu` в `core/format.ts`).
  Содержимое датасета (summary, notes, названия источников) — данные,
  остаются как есть на английском.
- **Пилюли PR/CIT** отображаются через `transitionLabel(status)` и
  `transitionTitle`-хелперы по статусу, а не через английские `label` из API.
- **Фильтрация/сортировка** — `core/filtering.ts`, порт доменного
  `filter-model`. Семантика должна совпадать с серверной нормализацией:
  max-фильтры исключают неизвестные значения, сортировка держит
  неизвестные последними в обоих направлениях, есть legacy-алиасы
  citizenship-фильтра. Не меняй семантику без обновления
  `packages/domain/filter-model.js` и тестов.
- **URL-состояние:** параметры `q, dnv, language, prCit, prPath, jusSoli,
  incomeMax, taxMax, citizenshipMax, sort, direction, selected` в
  `core/url-state.ts`; legacy-алиасы (`status`, `nomadTransition`,
  `citCategory`) обязаны продолжать читаться. Значения по умолчанию не
  пишутся в URL.
- **Upload JSON:** файл парсится локально, валидируется сервером через
  `POST /api/countries/preview`, ничего не сохраняется. Гонка «поздний
  ответ начальной загрузки vs upload» решается счётчиком версий в
  `DashboardPageComponent` — не удаляй эту защиту.
- **Палитра** — robotics-ai гамма opryavante.dev (токены `--color-*` в
  `styles.css`, шрифт Inter). Не возвращай старую гамму главной страницы
  (`#272727/#ff652e`) и Ubuntu: `tests/theme.test.mjs` это проверяет.
- Детали страны грузятся с `GET /api/countries/:country` только для
  канонического датасета; для загруженного файла собираются локально из
  сохранённой карты сырых данных.

## Тесты

- `npm run test:client` (Vitest, окружение jsdom). Спеки лежат рядом с кодом
  (`*.spec.ts`): логика в `core/`, компонентный smoke-тест в `features/dashboard/`.
- После изменения UI-строк обновляй ожидания в спеках в том же изменении.
- Полная проверка проекта — `npm run check` из корня.
