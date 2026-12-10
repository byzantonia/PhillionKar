# PhillionKar

A private-use adaptation of Krillion's daily dive using all seven questions, accepted answers, aliases, rarity tiers, and the 25-second timer from `phillionkar.json`.

The game uses the original public descent renderer, styles, font, ocean backgrounds, boat, mascot and rarity sprites. The local controller replaces the original remote question/answer APIs. Source provenance and adaptations are recorded in [vendor/NOTICE.md](vendor/NOTICE.md).

## Preview locally

Install Node.js 20 or newer, run `npm start`, then open http://127.0.0.1:4173. No dependency installation or build step is needed. Opening `index.html` directly will not work because browsers restrict loading the JSON pack from a local file.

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
- Progress is saved on this browser. The timer keeps running when you leave the tab.
- Replay the same seven-question pack as often as you like. Use PLAY AGAIN on the result screen or return to the surface to begin a new dive. There is no daily lock.
- The result screen includes a local logbook, the original dive-log chart, score bands, copy/share controls and expandable answer sheets with search and rarity filters.
- The interface contains the game and inline how-to instructions. Navigation menus, settings screens, archive/pack links and promotional content are removed.
- Sound uses the original synthesized audio and can be toggled with the speaker button.

All seven prompts remain the same each day because this repository contains one supplied pack. There is no remote leaderboard, shared accounts or friends service. No original analytics, advertising, cookie-consent scripts, payment flows, remote API calls or authentication data are bundled. The local game makes no external requests during play.

## Edit the pack

Edit `phillionkar.json` while keeping seven entries in `game.qs`. Each question has `q` (prompt) and `a` (answers); each answer has `t` (canonical name), `al` (aliases) and `k` (tier key). Change `game.secs` to adjust the timer. Changing the pack creates a new save identity so old progress does not apply to different questions.

## Checks

`npm test` checks pack validity, every answer and alias, normalization, typo suggestions, scoring and spoiler-free share text. Browser verification also covers all six rarity effects, the complete seven-round flow, timer expiry, save/resume, repeat plays, legacy daily-save compatibility, result answer sheets and mobile layout.

## Assets

Original source and asset provenance: [vendor/NOTICE.md](vendor/NOTICE.md). The VT323 font is by Peter Hull; its SIL Open Font License is included at `assets/VT323-LICENSE.txt`.

