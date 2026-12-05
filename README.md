# Artifacts

The catalogue of 73 open-source agent skills that turn Markdown or YAML into documents you can print: menus, invoices, comics, timetables and more.

**Live:** [artifacts.timurisa.com](https://artifacts.timurisa.com)

Each skill lives in its own repository under [github.com/isatimur](https://github.com/isatimur). Each one ships as a Claude Code plugin, a skills.sh skill and a Node command line tool with no dependencies. This repository builds only the catalogue page.

## What the page does

- Shows every skill as a card with its preview, its site, its GitHub repository and a one-click install command.
- Filters by seven categories. The category row stays on screen while you scroll.
- Searches names, descriptions and topics. Press `/` to jump to the search box.
- Keeps the filter and search in the URL, for example `#c=games-puzzles&q=grid`.
- Works without JavaScript: every card and link is in the HTML.

## Build

You need Node 20 or newer. The build has no dependencies.

```bash
npm run build     # writes dist/ from data/ and src/
```

Open `dist/index.html` through any static server, for example `python3 -m http.server -d dist`.

## Add a skill

1. Add the product to `data/products.json` (`name`, `description`, `topics`, `created`).
2. Add its name to one category in `data/categories.json`. The build stops if a product has no category, sits in two, or is unknown.
3. Make its card images: `npm run thumbs`. This reads `~/Dev/<name>/site/og.png` and writes three files to `public/thumbs/`: a 640 px JPEG fallback and WebP at 640 and 400 px. It needs macOS `sips` and `cwebp`, so run it on a Mac and commit the images.
4. Redraw the social image with the new count: `npm run og`. It needs Playwright; point `PLAYWRIGHT_PATH` at an install if it is not in this folder.
5. Run `npm run build` and check the page.

## For agents

The build also writes two machine-readable lists, so an agent can choose a skill for the user's task:

- [`/llms.txt`](https://artifacts.timurisa.com/llms.txt): every skill by category, with one line each and the install commands.
- [`/skills.json`](https://artifacts.timurisa.com/skills.json): the same data as JSON, with site, repository, topics and install commands for each skill.

## Layout

| Path | What it holds |
|---|---|
| `build.mjs` | Builds `dist/index.html` and `dist/404.html` |
| `data/` | Products and categories |
| `src/style.css`, `src/app.js` | Styles, plus the filter, search and copy script |
| `public/` | Fonts, card images, favicon and social image |
| `tools/` | Card-image and social-image scripts (`thumbs.mjs`, `og.mjs`, `og.html`) |

## Deploy

Vercel builds the site from `main` with `node build.mjs` and serves `dist/`. A push to `main` deploys to production. Branches get preview deployments.

## Licence

MIT. Each skill has its own licence in its own repository.
