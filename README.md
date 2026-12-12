# PhillionKar

A private-use adaptation of Krillion's daily dive using all seven questions, accepted answers, aliases, rarity tiers, and the 25-second timer from `phillionkar.json`.

The game uses the original public descent renderer, styles, font, ocean backgrounds, boat, mascot and rarity sprites. The local controller replaces the original remote question/answer APIs. Source provenance and adaptations are recorded in [vendor/NOTICE.md](vendor/NOTICE.md).

## Preview locally

Install Node.js 20 or newer, run `npm start`, then open http://localhost:4173. No dependency installation or build step is needed. Opening `index.html` directly will not work because browsers restrict loading the JSON pack from a local file.

## Host on GitHub Pages

1. Push this folder, including `vendor/`, `assets/`, `phillionkar.json` and `.nojekyll`, to your GitHub repository.
2. Open **Settings → Pages** in the repository.
3. Select **Deploy from a branch**, your branch, and **/ (root)**, then save.
4. Share the Pages URL after deployment finishes.

All active asset URLs are relative, so a project URL such as `https://YOUR-NAME.github.io/PhillionKar/` works. No API keys, npm installation, or GitHub Actions workflow are required.

Standard GitHub Pages sites are publicly accessible, including when their URL is shared only in a private Discord server. The answer pack is downloaded by each browser. Members-only access requires hosting with authentication.

## Gameplay and controls

- The original animated surface, descent, camera movement, water, boat, fish, particles, scanlines, depth ruler, mascot and interactive mascot effects.
- Original top HUD and bottom answer dock with sonar countdown, urgency effects and fuse bar.
- A three-second preview followed by 25 seconds per answer, as configured in the JSON.
- The same six rarity tiers, animations and scoring: 10, 15, 30, 60, 85 and 100 points. Every point sinks the player 10 metres.
- Canonical names and all supplied aliases are accepted. Matching ignores case, accents, punctuation and spacing. Unambiguous typo suggestions are previewed for confirmation unless this preference is disabled.
- Rejected answers allow another attempt while the timer runs. At the buzzer, the current draft is submitted; a miss earns zero points.
- Progress is saved separately for each day on this browser. Opening the menu pauses the timer; closing it resumes. The timer keeps running when you leave the tab without opening a menu.
- Replay any saved day as often as you like. Use PLAY AGAIN on the result screen or choose a day in Archives. There is no daily lock.
- The result screen includes a local logbook, the original dive-log chart, score bands, copy/share controls and expandable answer sheets with search and rarity filters.
- The original pixel menu contains only Archives on the public site. On localhost it also includes Admin. Puffer Party, other navigation and promotional content remain removed.
- Sound uses the original synthesized audio and can be toggled with the speaker button.

The saved day with the latest date appears on the home screen, including future-dated days. Archives lists every saved day, and direct day links still open the selected day. The original seven questions remain the first archived day. There is no remote leaderboard, shared accounts or friends service. No original analytics, advertising, cookie-consent scripts, payment flows, remote API calls or authentication data are bundled. The local game makes no external requests during play.

## Create questions and days locally

1. Run `npm start` from this checkout. If an older preview server is still running, stop it and restart it to load the new admin endpoints.
2. Open http://localhost:4173, open the menu, and choose **Admin** (or visit http://localhost:4173/admin.html).
3. Enter a question, then add answers individually or expand **Paste a list of answers**. Paste one answer per line, choose a default rarity and click **Add pasted answers**. Blank lines and duplicate answers are skipped. Answer, Rarity and comma-separated Aliases share one row (stacked on narrow screens). Adjust individual rarities as needed, then click **Save question**.
4. Enter a day title and date, select seven different questions in play order, then click **Save day**.
5. The editor saves to the local `phillionkar.json` file. Commit and push that JSON to `main` to publish the new questions/days on GitHub Pages.

To edit a saved question, expand **Browse questions** and click **Edit** beside it. The editor loads its prompt, answers, rarity tiers and comma-separated aliases. **Save changes** updates that question in place; **Cancel edit** returns to creating a new question. Editing keeps the question ID and all day references, and updates every day that uses it. Restart `npm start` after updating the app to load the editing endpoint.

The local server listens only on the loopback interface. Writes require an allowed localhost hostname, a same-origin request and a server-issued admin token. Invalid data is rejected; writes are serialized and use a temporary file plus atomic rename. Creating content appends it; editing replaces only the selected question’s prompt and answers. Other questions and day references are preserved.

GitHub Pages hosts the playable archive but cannot write to your checkout. The Admin menu item and form are unavailable on the public hostname. The admin page is not a remote editing service and does not commit or push automatically.

## JSON format

The existing `game` object stays intact, with the original seven questions under `game.qs`. Each question has `q` (prompt) and `a` (answers); each answer has `t` (canonical name), `al` (aliases) and `k` (tier key). Change `game.secs` to adjust the timer.

The editor creates two optional top-level arrays when needed:

- `questions`: newly created questions, with a stable `id`, `q` and `a`.
- `days`: dated dives, with `id`, `date` (YYYY-MM-DD), `title` and exactly seven distinct `questionIds`.

The original questions are referenced as `base-1` through `base-7`. The original day has ID `original` and date 2026-12-10 (override with `game.date` if needed). New days can reuse existing questions or select newly added ones. Adding content does not change the original day's saved-progress fingerprint. Editing a day's answers invalidates only saves whose question content has changed.

## Checks

`npm test` checks pack validity, every answer and alias, normalization, typo suggestions, scoring and spoiler-free share text. Tests also cover catalog compatibility, day release selection, invalid submissions, concurrent appends and localhost write restrictions. Browser verification covers the editor saving real fixture files, playable archives, isolated progress, menu pause/resume, public admin visibility and mobile layout.

## Assets

Original source and asset provenance: [vendor/NOTICE.md](vendor/NOTICE.md). The VT323 font is by Peter Hull; its SIL Open Font License is included at `assets/VT323-LICENSE.txt`.
