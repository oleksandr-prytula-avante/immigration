# Клиент (Angular 21) — инструкции для агентов

Стек: standalone-компоненты, signals, `ChangeDetectionStrategy.OnPush`,
zoneless (`provideZonelessChangeDetection`), `provideHttpClient(withFetch())`.
Сборка — `@angular/build:application`, результат в `dist/client/browser`
(этот путь ждёт сервер для отдачи статики — не меняй без правки сервера).

## Структура

```text
src/app/
  core/       countries-api.service, models, filtering, format, url-state, i18n
  features/   dashboard (страница), filter-panel, country-table, country-details
  shared/     status-pill, sourced-value
src/styles.css  глобальные стили и палитра
```

## Правила

- **Интерфейс двуязычный RU/EN.** Все пользовательские строки — ключи в
  `core/i18n/translations.ts` (RU и EN, паритет наборов ключей проверяет
  тест); в шаблонах `i18n.t('ключ')`, в форматтеры пробрасывай
  `i18n.current()`. Переключатель — в фиксированной шапке, выбор хранится
  в localStorage, по умолчанию язык браузера (`LanguageService`).
  Денежный формат локализован (`ru-RU` с NBSP / `en-US`), периоды — с
  плюрализацией (`formatYears`, `pluralRu`). Содержимое датасета
  (summary, notes, названия источников) — данные, остаются как есть.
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
- **Палитра и каркас** — robotics-ai гамма opryavante.dev (токены `--color-*`
  и `--paper/--panel` в `styles.css`): фиксированная шапка с blur и брендом
  (без крупного заголовка страницы), панели и поля без бордеров,
  градиентные поверхности, Inter 16px, подсветка фокуса фильтров и
  активной строки. Не возвращай старую гамму главной страницы
  (`#272727/#ff652e`) и Ubuntu: `tests/theme.test.mjs` это проверяет.
- Детали страны грузятся с `GET /api/countries/:country` только для
  канонического датасета; для загруженного файла собираются локально из
  сохранённой карты сырых данных.

## Тесты

- `npm run test:client` (Vitest, окружение jsdom). Спеки лежат рядом с кодом
  (`*.spec.ts`): логика в `core/`, компонентный smoke-тест в `features/dashboard/`.
- После изменения UI-строк обновляй ожидания в спеках в том же изменении.
- Полная проверка проекта — `npm run check` из корня.
