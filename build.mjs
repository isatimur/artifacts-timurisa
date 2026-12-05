// Static catalogue build. Run: node build.mjs
// Reads data/products.json + data/categories.json, copies public/ into dist/, writes the pages.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const dist = join(root, 'dist')
const SITE = 'https://artifacts.timurisa.com'
const GH = 'https://github.com/isatimur'

const products = JSON.parse(readFileSync(join(root, 'data/products.json'), 'utf8'))
const categories = JSON.parse(readFileSync(join(root, 'data/categories.json'), 'utf8'))
const byName = new Map(products.map((p) => [p.name, p]))

// Every product sits in exactly one category.
const seen = new Map()
for (const c of categories) for (const n of c.items) {
  if (!byName.has(n)) throw new Error(`Unknown product in categories: ${n}`)
  if (seen.has(n)) throw new Error(`Product in two categories: ${n}`)
  seen.set(n, c)
}
for (const p of products) if (!seen.has(p.name)) throw new Error(`Product without category: ${p.name}`)

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// One plain line per product, taken from the first sentence of the description.
function tagline(p) {
  let d = p.description.trim()
  d = d.replace(/^Agent skill:\s*/i, '')
  d = d.replace(/^Agent skill and zero-dependency (?:Node )?CLI:\s*/i, '')
  d = d.replace(/^Agent skill and zero-dependency (?:Node )?CLI that turns\s*/i, 'Turns ')
  const m = d.match(/^.*?[.!?](?=\s|$)/)
  let s = (m ? m[0] : d).replace(/[.]$/, '')
  s = s.charAt(0).toUpperCase() + s.slice(1)
  return s + '.'
}

const mosaicNames = ['menu-md', 'comic-md', 'calendar-md', 'timetable-md', 'invoice-md', 'poster-md', 'zine-md', 'stitchchart-md', 'crossword-md', 'certificate-md', 'fieldguide-md', 'familytree-md']
const total = products.length

const head = (title, desc, path, extra = '') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}">
<link rel="alternate" type="application/json" href="/skills.json" title="All skills as JSON">
<meta name="theme-color" content="#eceee8">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/big-shoulders-display-800-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/hanken-grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/style.css">
${extra}</head>
`

const mark = `<svg class="mark" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 1v22M1 12h22" stroke="currentColor" stroke-width="2"/></svg>`

const header = `<header class="top">
  <a class="brand" href="/">${mark}<span>Artifacts</span></a>
  <nav aria-label="Main">
    <a href="#skills">Skills</a>
    <a href="#install">Install</a>
    <a href="${GH}">GitHub</a>
  </nav>
</header>
<div class="ruler" aria-hidden="true"></div>
`

const footer = `<footer class="foot">
  <p>Made by <a href="https://timurisa.com">Timur Isachenko</a>. Source on <a href="${GH}">github.com/isatimur</a>. For agents: <a href="/llms.txt">llms.txt</a> and <a href="/skills.json">skills.json</a>.</p>
</footer>
`

// Card image: WebP at 400 and 640 px, JPEG fallback. tools/thumbs.mjs writes all three.
const CARD_SIZES = '(min-width: 1040px) 400px, (min-width: 720px) 46vw, 92vw'
const thumb = (name, sizes, attrs) => `<picture><source type="image/webp" srcset="/thumbs/${name}-400.webp 400w, /thumbs/${name}.webp 640w" sizes="${sizes}"><img src="/thumbs/${name}.jpg" width="640" height="320" ${attrs}decoding="async" alt=""></picture>`

// Drawn arrow for outbound links; same stroke as the brand mark.
const arrow = '<svg class="out" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 9 9 3M4 3h5v5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>'

function card(p) {
  const site = `https://isatimur.github.io/${p.name}/`
  const repo = `${GH}/${p.name}`
  const cmd = `npx skills add isatimur/${p.name}`
  const cat = seen.get(p.name)
  const hay = [p.name, p.description, ...(p.topics || [])].join(' ').toLowerCase()
  return `<li class="plate" data-search="${esc(hay)}">
  <a class="plate-img" href="${site}" tabindex="-1" aria-hidden="true">${thumb(p.name, CARD_SIZES, 'loading="lazy" ')}</a>
  <div class="plate-body">
    <h3><a href="${site}">${esc(p.name)}</a></h3>
    <p>${esc(tagline(p))}</p>
    <div class="plate-links"><a href="${site}" aria-label="${esc(p.name)} site">Site${arrow}</a><a href="${repo}" aria-label="${esc(p.name)} on GitHub">GitHub${arrow}</a></div>
    <button class="copy" type="button" data-cmd="${esc(cmd)}" data-name="${esc(p.name)}" aria-label="Copy install command for ${esc(p.name)}"><code><span>npx skills add</span> <span>isatimur/${esc(p.name)}</span></code><span class="copy-state" aria-hidden="true">Copy</span></button>
  </div>
</li>`
}

const chips = [
  `<button type="button" class="chip" data-cat="all" aria-pressed="true">All <span>${total}</span></button>`,
  ...categories.map((c) => `<button type="button" class="chip" data-cat="${c.slug}" aria-pressed="false">${esc(c.name)} <span>${c.items.length}</span></button>`),
].join('\n      ')

const sections = categories.map((c) => `<section class="group" data-cat="${c.slug}" aria-labelledby="g-${c.slug}">
  <header class="group-head"><h2 id="g-${c.slug}">${esc(c.name)}</h2><p>${esc(c.blurb)}</p></header>
  <ul class="grid">
${c.items.map((n) => card(byName.get(n))).join('\n')}
  </ul>
</section>`).join('\n')

const mosaic = mosaicNames.map((n) => `<li>${thumb(n, '(min-width: 1040px) 220px, (min-width: 600px) 25vw, 50vw', '')}</li>`).join('')

const demo = 'menu-md'
const index = head(
  `Artifacts: ${total} agent skills that make printable documents`,
  `${total} open-source agent skills by Timur Isachenko. Each turns Markdown or YAML into a printable document: menus, invoices, comics, timetables and more.`,
  '/'
) + `<body>
<a class="skip" href="#skills">Skip to the skills</a>
${header}
<main>
<section class="hero">
  <div class="hero-text">
    <h1>Documents you can print, from plain text.</h1>
    <p class="lede">${total} open-source skills for your coding agent. Each one turns Markdown or YAML into a document: a menu, an invoice, a comic, a timetable.</p>
    <p class="sub">Each skill ships as a Claude Code plugin, a skills.sh skill and a Node command line tool with no dependencies.</p>
    <p class="cta"><a class="btn" href="#skills">Browse the ${total} skills</a><a class="btn btn-quiet" href="#install">How to install</a></p>
  </div>
  <ul class="mosaic" aria-hidden="true">${mosaic}</ul>
</section>

<section class="finder" id="skills" aria-label="Find a skill">
  <div class="finder-bar">
    <div class="search">
      <label for="q">Search</label>
      <input id="q" type="search" placeholder="Try menu, QR, CSV or crossword" autocomplete="off" spellcheck="false">
    </div>
    <p class="count" id="count" role="status" aria-live="polite">Showing ${total} of ${total} skills.</p>
  </div>
</section>
<nav class="chipbar" aria-label="Filter by category">
  <div class="chips" role="group" aria-label="Categories">
      ${chips}
  </div>
</nav>

<div class="catalogue" id="catalogue">
${sections}
<div class="empty" id="empty" hidden>
  <p>No skill matches that search.</p>
  <button type="button" class="btn btn-quiet" id="reset">Clear search and filter</button>
</div>
</div>

<section class="install" id="install" aria-labelledby="install-h">
  <h2 id="install-h">How to install</h2>
  <p class="install-lead">Pick one way. The examples use <strong>${demo}</strong>. Swap in any skill name.</p>
  <div class="install-grid">
    <article class="box">
      <h3>Claude Code plugin</h3>
      <p>Add the repository as a marketplace, then install the plugin.</p>
      <pre><code>/plugin marketplace add isatimur/${demo}
/plugin install ${demo}@${demo}</code></pre>
    </article>
    <article class="box">
      <h3>skills.sh</h3>
      <p>Add the skill to any agent that reads skills.</p>
      <pre><code>npx skills add isatimur/${demo}</code></pre>
    </article>
    <article class="box">
      <h3>Node CLI</h3>
      <p>Run it straight from GitHub. It has no dependencies.</p>
      <pre><code>npx github:isatimur/${demo}</code></pre>
    </article>
  </div>
</section>

<section class="sister" aria-labelledby="sister-h">
  <h2 id="sister-h">Sister project</h2>
  <p>presentation-md is the flagship of this family. It turns Markdown into slide decks. It is not one of the ${total} skills above.</p>
  <p class="cta"><a class="btn btn-quiet" href="https://github.com/isatimur/presentation-md">presentation-md on GitHub</a></p>
</section>
</main>
${footer}
<p class="sr-only" id="announce" role="status" aria-live="polite"></p>
<script src="/app.js" defer></script>
</body>
</html>
`

const notFound = head('Page not found | Artifacts', 'This page does not exist.', '/404.html', '<meta name="robots" content="noindex">\n') + `<body>
${header.replace('href="#skills"', 'href="/#skills"').replace('href="#install"', 'href="/#install"')}
<main class="lost">
  <h1>This page is not here.</h1>
  <p>The link may be old, or mistyped. The catalogue lists all ${total} skills.</p>
  <p><a class="btn" href="/">Back to the catalogue</a></p>
</main>
${footer}
</body>
</html>
`

rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })
if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), dist, { recursive: true })
cpSync(join(root, 'src/style.css'), join(dist, 'style.css'))
cpSync(join(root, 'src/app.js'), join(dist, 'app.js'))
writeFileSync(join(dist, 'index.html'), index)
writeFileSync(join(dist, '404.html'), notFound)

// Machine-readable index, so an agent can pick the right skill for a task.
const entries = categories.flatMap((c) => c.items.map((n) => {
  const p = byName.get(n)
  return {
    name: p.name, category: c.name, summary: tagline(p), topics: p.topics || [],
    site: `https://isatimur.github.io/${p.name}/`, repo: `${GH}/${p.name}`,
    install: {
      skills: `npx skills add isatimur/${p.name}`,
      claudePlugin: [`/plugin marketplace add isatimur/${p.name}`, `/plugin install ${p.name}@${p.name}`],
      cli: `npx github:isatimur/${p.name} help`,
    },
  }
}))
writeFileSync(join(dist, 'skills.json'), JSON.stringify({ name: 'Artifacts', site: SITE, count: total, skills: entries }, null, 2) + '\n')

const llms = `# Artifacts

> ${total} open-source agent skills. Each one turns Markdown or YAML into a printable document (HTML, print to PDF). Each skill is a Claude Code plugin, a skills.sh skill and a zero-dependency Node CLI.

Pick the skill whose summary matches the user's document, then install it:
- Any agent that reads skills: \`npx skills add isatimur/<name>\`
- Claude Code: \`/plugin marketplace add isatimur/<name>\`, then \`/plugin install <name>@<name>\`
- No install: \`npx github:isatimur/<name> help\`

The same list as JSON: ${SITE}/skills.json

${categories.map((c) => `## ${c.name}\n\n${c.items.map((n) => `- [${n}](https://isatimur.github.io/${n}/): ${tagline(byName.get(n))}`).join('\n')}`).join('\n\n')}
`
writeFileSync(join(dist, 'llms.txt'), llms)

writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`)
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}/</loc></url></urlset>\n`)
console.log(`Built ${total} products in ${categories.length} categories -> dist/`)
