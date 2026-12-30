# PrimeMove — Chess.com & Lichess Analytics

Статистика партій на Chess.com і Lichess проти суперників різного рейтингу та пошук свого найкращого часу для гри.

Client-side застосунок (React + TypeScript + Tailwind, Vite). Бекенд і токени не потрібні: усі дані беруться з публічних API Chess.com і Lichess.

```
npm install
npm run dev      # http://localhost:5173/?user=hikaru  або  ?platform=lichess&user=drnykterstein
npm run build    # статична збірка в dist/
```

Без параметра `platform` посилання відкриваються для Chess.com (зворотна сумісність).

- `src/lib/core.ts`: уніфікована модель партії `NormalizedGame`, періоди, помилки, прогрес. Уся статистика й UI працюють лише з нею.
- `src/lib/chesscom.ts`: адаптер Chess.com — архіви, вибір лише потрібних місяців, пачки по 3 запити з паузою, повтори при 429/5xx, кеш на час сесії.
- `src/lib/lichess.ts`: адаптер Lichess — NDJSON-стрім `/api/games/user` (`accuracy=true`, `moves=false`, `since`) з буферизацією рядків, зупинка з показом уже отриманих партій, кеш із повторним використанням ширшого періоду, строго один запит одночасно.
- `src/lib/source.ts`, `src/lib/useGames.ts`: вибір адаптера за платформою, миттєвий результат із кешу без спінера.
- `src/lib/finals.ts`: причини завершення партій (`termination` у `NormalizedGame`), баланс по часу, стійкість, головний сценарій перемог.
- `src/lib/profile.ts`, `src/components/PlayerAvatar.tsx`: профіль гравця (аватар, титул, країна) окремим запитом паралельно з іграми, кеш у пам'яті, монограма як запасний варіант.
- `src/lib/performance.ts`, `src/components/Perf.tsx`: Performance Rating за Ело (бінарний пошук, обмеження ±400 від середнього суперника) — картка в Summary, колонка Perf у таблицях, інсайти й тултипи у «Час і дні».
- `src/lib/streaks.ts`, `src/components/StreaksBar.tsx`: найдовші серії перемог і поразок (нічия перериває обидві), серія й відсоток партій без поразок, поточна серія й останні 10 партій з посиланнями.
- `src/lib/recentUsers.ts`, `src/components/UsernameInput.tsx`: історія успішно завантажених ніків (до 8 на платформу, localStorage) і власний список підказок із клавіатурною навігацією.
- `src/lib/stats.ts`: фільтри, діапазони рейтингу, Score %, точність (Game Review на Chess.com, комп'ютерний аналіз на Lichess; партії без аналізу в середнє не входять).
- `src/lib/countries.ts`: країни суперників — на Chess.com профіль на кожного (черга по 3 запити), на Lichess batch `POST /api/users` по 300; окремий кеш у localStorage для кожної платформи, назви через Intl.DisplayNames, emoji-прапори.
- `src/components/*`: фільтри, картки підсумку, вкладки «За рейтингом», «Час і дні» (час доби, дні тижня, теплова карта, ігор на день і результат залежно від номера гри в дні), «Фінали» (як закінчуються перемоги, поразки й нічиї, профіль стилю) і «За країнами», стани помилок і прогресу.
- Прапори на Windows: шрифт-поліфіл `country-flag-emoji-polyfill` (віддається з власної збірки). Графіка прапорів — [Twemoji](https://github.com/twitter/twemoji), CC BY 4.0.
- `public/favicon.svg`, `src/components/Logo.tsx`: логотип PrimeMove.
