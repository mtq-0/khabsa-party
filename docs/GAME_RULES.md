# Game rules and differences from KHABSA 1

The original project (mtq-0/khabsa) was the source of truth for the 8 classic games. Rules and scoring were kept;
the presentation, pacing and code are new. Differences are listed per game.

| Game | Players | Source |
|---|---|---|
| مين برا السالفة؟ | 3–12 | KHABSA 1 |
| مين الأطرش بالزفة؟ | 3–12 | KHABSA 1 |
| مين برا الصورة؟ | 3–12 | KHABSA 1 |
| مين برا الرسمة؟ | 3–11 | KHABSA 1 |
| مين غالباً؟ | 3–12 | KHABSA 1 |
| ممنوع تحكي! | 4–12 | KHABSA 1 |
| تحدي السرعة | 1–12 | KHABSA 1 |
| ارسم وخمّن | 2–12 | KHABSA 1 |
| المتهم البريء، كذبة وصدّقوها، الكلمة الملعونة، خربط الرسمة، المهمة السرية، محكمة خبصة، مزاد المجانين، نفس المخ، اضحكني إذا بتقدر، خمس ثواني | see catalogue | expansion brief |
| مين من جماعتي؟، شاهد عيان | 4–12, 1–12 | KHABSA 2 originals |

## Kept as in KHABSA 1
- Outsider family: random fair asker/target turns until everyone is ready (each player at least one turn, two
  time-outs count as done), secret vote, tie at the cut-off favours the outsider, outsider guess (12 word options /
  6 picture options / 6 drawing options), scoring +1 correct vote, +2 undetected outsider, +1 correct guess.
  Fair outsider selection across rounds and games; a round is replayed with new content if the outsider leaves.
- Picture modes easy/normal/hard (no picture / similar / look-alike). Same licensed Wikimedia photos with credits.
- Drawing outsider: one line per turn in the player's own colour, minimum laps before voting.
- Most likely: majority voters +1, title for the top vote-getter, anonymous or open voting.
- Taboo: two teams, explainer rotation, +1 correct, −1 buzz (once per card), limited skips, typed guesses matched.
- Speed quiz: 100 + up to 50 speed + 25 first + streak bonus up to 50, timing on the server.
- Draw & guess: 3 word choices, time-decaying points + first bonus, drawer +25 per guesser, letter hints.

## Changed (documented on purpose)
- **Categories**: one category (or all) per game instead of a multi-select list. Simpler on phones.
- **Draw & guess team scoring** option was dropped (individual scoring only); team play lives in Taboo.
- **Admin CMS, custom content packs, TMDB posters, public matchmaking** from KHABSA 1 were not rebuilt. Content is
  versioned JSON in `content/`; adding packs is editing files, reviewed through git.
- **Email accounts** became username + password (no email provider needed). Guests can upgrade in place.
- **Voice** moved from LiveKit (external SFU account) to a WebRTC mesh (see VOICE.md).

## New games — key rules
- **المتهم البريء**: detective + witnesses know the case (where/what/when picked at random from each case's options, so
  cases replay differently); the suspect only knows the headline. Detective questions players (timed), accuses.
  Caught: detective +3, witnesses +1 each. Missed: suspect +3. Suspect then guesses one hidden detail (+1).
- **كذبة وصدّقوها**: lies too close to the truth are rejected (typo-tolerant Arabic match); identical lies merge and
  share credit; house lies pad small games. Truth +2, +1 per player fooled.
- **الكلمة الملعونة**: everyone sees the others' cursed words, never their own. Reporting pauses the round clock; the
  other players confirm within 12 s (strict majority), the accused may admit. Confirmed +2 to the reporter, the
  target loses a life and gets a new word; false report −1 and an 8 s cooldown on that target. Lives left = points.
- **خربط الرسمة**: chains rotate one seat per step (write → draw → describe …), all simultaneous; drawings are
  auto-submitted before the deadline. Votes for best drawing and best description (+1 each); a chain whose last
  description still matches the first sentence gives +2 to everyone in it.
- **المهمة السرية**: exposing = choose the target's mission among 4 (correct +2 and burns it, wrong −1, 2 tries).
  Claimed missions are verified by the others (majority → +3).
- **محكمة خبصة**: defendant (fair pick), prosecutor and lawyer (rotating), jury. Evidence cards are played during
  timed speeches. Guilty → prosecutor +3; innocent (ties included) → lawyer +3, defendant +2; majority jurors +1.
- **مزاد المجانين**: fake money only. Each lot has a hidden value (some negative); one rotating player gets a truthful
  range hint. Bids extend the clock to at least 5 s. Three of a set = +400. Final net worth decides.
- **نفس المخ**: answers are grouped by normalised Arabic (alef/ya/ta-marbuta forms, article, digits, repeated
  letters), small typos and a synonym list; players may request merges (strict majority). +1 per matching player.
- **اضحكني إذا بتقدر**: illustrated situations; anonymous captions; +1 per vote, +3 if every other voter chose you.
- **خمس ثواني**: hot seat in turns, three answers out loud, others judge (ties pass). Round r is worth r points and uses
  harder prompts.
- **مين من جماعتي؟ (original)**: two hidden teams with close words; one-word clues (the word itself is refused);
  everyone secretly picks a partner and guesses the other team's word. Mutual same-team pick +3 each, one-way +1,
  other word guessed +2. Tension: clear enough for your team, vague enough for the other team.
- **شاهد عيان (original)**: procedurally generated rooftop scenes (characters, colours, hats, props, sky) shown for a
  few seconds; generated questions; final question shows the scene again with exactly one change. 100 + speed bonus.

## User-generated content safety
All free text (answers, lies, captions, clues, chat, names) is length-limited, stripped of control/bidi characters
and passed through a normalised profanity mask. Secret words are masked in chat while secret. Players can report
other players or specific captions/lies (stored in D1 `reports`); hosts can kick (room ban) and disable chat.

## TMDB images (added 2026-12-30)
- مين برا السالفة؟: 338 movie / TV / cartoon words show their poster (Arabic poster when TMDB has one) to the
  players who know the word only; the outsider never receives it. The poster is shown again at the round reveal.
- مين برا الصورة؟: 65 new hand-picked look-alike pairs (30 movies, 16 TV, 19 cartoons) using text-free TMDB stills
  (backdrops without a language tag), reviewed visually. They join the 225 Wikimedia pairs; pick the "أفلام",
  "مسلسلات وبرامج" or "كرتون" category to get only them.
- Images load from TMDB's CDN (`image.tmdb.org`, allowed in the CSP). The API key is used only by
  `scripts/tmdb.mjs` at build time and is not stored in the repo or the Worker. Refresh: `TMDB_KEY=… node scripts/tmdb.mjs && node scripts/tmdb-build.mjs`.
- Attribution in Settings; non-commercial use. Commercial use needs a TMDB licence.
