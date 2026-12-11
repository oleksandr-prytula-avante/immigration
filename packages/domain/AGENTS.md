# Домен (@immigration/domain) — инструкции для агентов

Каноническая чистая логика проекта: валидация и нормализация датасета,
маршруты цифровых кочевников, PR- и citizenship-ревью, фильтрация и
сортировка для панели.

Исходники TypeScript: `src/dataset-model.ts`, `src/filter-model.ts`,
`src/nomad-route.ts`, `src/pr-transition.ts`, `src/citizenship-review.ts`,
`src/route-semantics.ts`. Сборка (`npm run build:domain` из корня)
компилирует их в `dist/` (ESM + сгенерированные `.d.ts`); `dist/` в
`.gitignore` и не коммитится.

## Правила

- **TypeScript, ноль runtime-зависимостей.** Потребители домена:
  - сервер (`back/`) — по имени пакета `@immigration/domain/<file>.js`
    (exports → `dist/`); серверная сборка зависит от `build:domain`
    (в `build:server` он включён), для типов в `back/tsconfig.base.json`
    есть `paths`-маппинг на `dist/*.d.ts`;
  - исследовательский пайплайн (`research/*.ts`, `scripts/*.ts`, запуск
    через `tsx`) и тесты (`node --import tsx --test`) импортируют исходники
    напрямую: `../packages/domain/src/<file>.js` (NodeNext-спецификатор
    `.js` резолвится tsx/tsc в соседний `.ts`).
- При добавлении экспорта: добавь запись в `exports` в `package.json`
  пакета (types → `dist/<file>.d.ts`, default → `dist/<file>.js`) и
  сигнатуру в исходнике; `.d.ts` генерируются сборкой сами.
- **Один источник правды.** Сервер, валидатор (`research/validate-dataset.ts`),
  импортёр в Supabase и тесты используют этот код. UI-порты в клиенте
  (`front/src/app/core/filtering.ts`) обязаны повторять семантику, а не наоборот.
- **Сообщения об ошибках валидации — на английском, и на них завязаны тесты**
  (регулярки в `tests/*.test.mjs`, например `/must/`, `/official languages/`).
  Не переводи и не перефразируй сообщения, не обновив тесты в том же изменении.
- Семантика, которую легко сломать: неизвестные значения в максимумах
  исключаются фильтрами; сортировка держит null последним в обоих
  направлениях; availability маршрута требует цитированных источников;
  `confirmed` CIT/PR требуют полного документированного пути для
  иностранного удалённого работника. Покрыто тестами в `tests/` — гоняй их.
- Датасет валидируется `research/validate-dataset.ts` (≥15 источников на
  страну и т.д.); правки нормализации сверяй с `npm run data:validate`.

## Проверка

```bash
npm run build:domain     # tsc: src/*.ts -> dist/ (+ декларации)
npm test                 # сборка домена + node-тесты (tsx)
npm run data:validate
npm run check            # полный прогон из корня
```
