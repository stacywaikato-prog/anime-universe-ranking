# Daily Gauntlet: design

Approved by Stacy, 17 Dec 2026 (preview first; nothing goes live until she has played it).

**Why:** give visitors a reason to return each day, and lead them to vote (537 votes from 7 people so far).

**Play:** five opponents, five rounds, each judged on one stat. Seven fighters in hand, each usable once, stats hidden
until the round is fought. Higher stat wins. One go a day, same puzzle for everyone on that calendar date.

**Rules that matter**
- One physical stat a day (attack, speed or durability: they nearly copy overall rank) plus Battle IQ, Intelligence, Hax, Immortality.
- Every puzzle can be won 5/5; no hand fighter is within 5 points of an opponent on that round's stat, so no ties or coin flips.
- Always playing your highest stat must not give 5/5: holding fighters back is the game.
- Evidence scores only (`power`), so votes arriving during the day do not change the puzzle.
- No sign-in. Progress and streak live in the browser. Sharing is spoiler-free.

**Approaches:** Guess the Fighter (runs out after ~100 days), Higher or Lower (quick, shallow), Gauntlet (picked: real choices, rarely repeats).

**Not now:** accounts, global results, practice mode, sound.

**Parts:** `lib/gauntlet.ts` (pure rules), `components/gauntlet.tsx` (game), `app/play/page.tsx` (page), nav + home link + sitemap.
