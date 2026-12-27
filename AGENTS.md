# Leen

Leen is one product with two apps: movies, shows and live TV from IPTV (M3U, Xtream), Plex and Jellyfin, with one account and one look.

| Folder | What it is | Stack | Git |
| --- | --- | --- | --- |
| `web/` | Leen TV: the web app for browsers, and for phones as an installed PWA; also an older webOS package | React, TypeScript, Vite, pnpm | this folder's repo, `leen-iptv` |
| `tv/` | Leen Player: the native app for LG TVs (webOS 5 and newer) and the desktop | Rust, SDL2, OpenGL ES 2 | its own repo inside `tv/`, no remote yet |

**Before working in a folder, read its own guide: `web/AGENTS.md` or `tv/AGENTS.md`.** They hold the commands, the structure and the rules; this file only says what is shared. Everywhere here `CLAUDE.md` is a link to `AGENTS.md`: edit `AGENTS.md`.

This folder is the git repo `leen-iptv` (the web app lives in `web/`, CI in `.github/`). `tv/` keeps its own `.git` and is not tracked by it. Run pnpm inside `web/` and cargo inside `tv/`.

## How the two relate

- **`tv/` leads the look.** The web app's default layout (Spotlight) is a clone of it: the TV's 1920x1080 pixels / 20 = rem. A change to a shared page goes to both, or the answer says which one was left out. Compare `tv/crates/leen/src/screens/` with `web/src/layouts/spotlight/`.
- **They share one account.** The same Supabase project, the same `user_data` row, the same encrypted snapshot. `web/src/lib/sync/` is the original and `tv/crates/leen-sync` follows it; the TV's tests replay files made by the web's code. A change to the format has to keep the other app, and older installs, working.
- **Title ids are shared** (`<source>|<kind>|<id>`), so favorites and history follow the person between them.
- **The TV's metadata, matching and logo code is a port of the web's** (`web/src/lib/meta/`, `logos-pure.ts`, `fixes-pure.ts` -> `tv/crates/leen-meta`).
- **Ask Leen is the other way round:** `web/src/voice/` is a port of `tv/crates/leen/src/voice` and `tv/crates/leen-app/src/voice`.
- The apps find each other by relative path (`../web`, `../tv`), so keep both folders here under these names.

## Quick commands

| What | Command |
| --- | --- |
| Web dev server | pm2 process `iptv-client`, port 4010 |
| Web checks | `cd web && pnpm exec tsc -b && pnpm build`, and `node scripts/<name>.check.ts` |
| Desktop app (also the TV simulator) | `cd tv && cargo run --release` |
| TV checks | `cd tv && cargo test --workspace && cargo clippy --workspace --all-targets` |
| TV package | `cd tv && scripts/build-webos.sh` |

## Rules for both

- Never commit unless asked. Commit messages carry no `Co-Authored-By` or other AI attribution.
- Never print, commit or paste secrets: `.env` files, keys, tokens, IPTV usernames and passwords, real playlist URLs.
- Never give an AI tool, or anyone, access to a repository, this machine or an account.
- The web app is not tested in a browser by an agent (the user checks the UI); the TV app may be driven in its simulator. Each guide says how to verify.
- The smallest change that works, in the style already there. Say what was run and what was not.
