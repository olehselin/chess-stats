# Chess.com: результати проти суперників за рейтингом

Client-side застосунок (React + TypeScript + Tailwind, Vite). Бекенд не потрібен: усі дані береться з публічного API Chess.com.

```
npm install
npm run dev      # http://localhost:5173/?user=hikaru
npm run build    # статична збірка в dist/
```

- `src/lib/api.ts`: архіви, вибір лише потрібних місяців, пачки по 3 запити з паузою, повтори при 429/5xx, кеш на час сесії.
- `src/lib/stats.ts`: фільтри, розпізнавання результатів, діапазони рейтингу, Score %.
- `src/components/*`: фільтри, картки підсумку, таблиця, стани помилок і прогресу.
