# PrimeMove — Chess.com Analytics

Статистика партій на Chess.com проти суперників різного рейтингу та пошук свого найкращого часу для гри.

Client-side застосунок (React + TypeScript + Tailwind, Vite). Бекенд не потрібен: усі дані беруться з публічного API Chess.com.

```
npm install
npm run dev      # http://localhost:5173/?user=hikaru
npm run build    # статична збірка в dist/
```

- `src/lib/api.ts`: архіви, вибір лише потрібних місяців, пачки по 3 запити з паузою, повтори при 429/5xx, кеш на час сесії.
- `src/lib/stats.ts`: фільтри, розпізнавання результатів, діапазони рейтингу, Score %, точність (поле `accuracies` з Game Review; партії без аналізу в середнє не входять).
- `src/lib/countries.ts`: країни суперників — профілі на вимогу, кеш у localStorage, черга по 3 запити, назви через Intl.DisplayNames, emoji-прапори.
- `src/components/*`: фільтри, картки підсумку, вкладки «За рейтингом», «Час і дні» (час доби, дні тижня, теплова карта) і «За країнами», стани помилок і прогресу.
- Прапори на Windows: шрифт-поліфіл `country-flag-emoji-polyfill` (віддається з власної збірки). Графіка прапорів — [Twemoji](https://github.com/twitter/twemoji), CC BY 4.0.
- `public/favicon.svg`, `src/components/Logo.tsx`: логотип PrimeMove.
