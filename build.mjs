// Static catalogue build. Run: node build.mjs
// Reads data/products.json + data/categories.json + data/marketplace.json, copies public/ into dist/, writes the pages.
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
// Skill collections by other authors that we use alongside ours.
const market = JSON.parse(readFileSync(join(root, 'data/marketplace.json'), 'utf8'))

// Every product sits in exactly one category.
const seen = new Map()
for (const c of categories) for (const n of c.items) {
  if (!byName.has(n)) throw new Error(`Unknown product in categories: ${n}`)
  if (seen.has(n)) throw new Error(`Product in two categories: ${n}`)
  seen.set(n, c)
}
for (const p of products) if (!seen.has(p.name)) throw new Error(`Product without category: ${p.name}`)

// Every marketplace collection needs a GitHub owner/repo, an author, a summary and its picks.
if (!market.length) throw new Error('Marketplace is empty')
const marketSeen = new Set()
for (const m of market) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(m.repo ?? '')) throw new Error(`Bad marketplace repo: ${m.repo}`)
  if (marketSeen.has(m.repo)) throw new Error(`Marketplace repo twice: ${m.repo}`)
  marketSeen.add(m.repo)
  for (const k of ['author', 'about']) if (typeof m[k] !== 'string' || !m[k].trim()) throw new Error(`Marketplace ${m.repo} needs ${k}`)
  if (!Array.isArray(m.picks) || !m.picks.length) throw new Error(`Marketplace ${m.repo} needs picks`)
  if (m.picks.some((n) => typeof n !== 'string' || !n) || new Set(m.picks).size !== m.picks.length) throw new Error(`Marketplace ${m.repo} has a bad or repeated pick`)
}

// Cross-references: each product names 3 of ours that pair with it, and optionally skills from the collections above.
// Each "why" completes "Use it when ...". tools/related-skill-md.mjs writes the same data into every SKILL.md.
const related = JSON.parse(readFileSync(join(root, 'data/related.json'), 'utf8'))
const picks = new Map(market.map((m) => [m.repo, new Set(m.picks)]))
const why = (s, where) => { if (typeof s !== 'string' || !s.trim() || /[.]$/.test(s)) throw new Error(`${where}: "why" must be a phrase without a final full stop`) }
for (const n of Object.keys(related)) if (!byName.has(n)) throw new Error(`Unknown product in related: ${n}`)
for (const p of products) {
  const r = related[p.name]
  if (!r) throw new Error(`No related entry for ${p.name}`)
  for (const k of Object.keys(r)) if (k !== 'pairs' && k !== 'also') throw new Error(`related.${p.name} has unknown key ${k}`)
  const names = Object.keys(r.pairs || {})
  if (names.length !== 3) throw new Error(`related.${p.name} needs exactly 3 pairs`)
  for (const n of names) {
    if (n === p.name) throw new Error(`related.${p.name} pairs with itself`)
    if (!byName.has(n)) throw new Error(`related.${p.name} pairs with unknown ${n}`)
    why(r.pairs[n], `related.${p.name}.${n}`)
  }
  for (const a of r.also || []) {
    if (!picks.get(a.repo)?.has(a.skill)) throw new Error(`related.${p.name} names ${a.repo} ${a.skill}, which is not a marketplace pick`)
    why(a.why, `related.${p.name}.${a.skill}`)
  }
}
const pairsOf = (p) => Object.entries(related[p.name].pairs).map(([n, w]) => ({ p: byName.get(n), why: w }))
const alsoOf = (p) => related[p.name].also || []
const alsoInstall = (a) => `npx skills add ${a.repo} --skill ${a.skill}`
// What other skills say a product is for: search terms in the visitor's words ("packing list" finds checklist-md).
const pointedAt = new Map(products.map((p) => [p.name, []]))
for (const p of products) for (const { p: q, why: w } of pairsOf(p)) pointedAt.get(q.name).push(w)
// Every product is someone's pair, so each one is reachable from another skill page and its SKILL.md.
for (const [n, ws] of pointedAt) if (!ws.length) throw new Error(`No product pairs with ${n}`)

// One Claude Code plugin marketplace for all products; its manifest is in the repo root and on the site.
const MARKET_NAME = 'artifacts'
const MARKET_REPO = 'isatimur/artifacts-timurisa'
const marketAdd = `/plugin marketplace add ${MARKET_REPO}`
const pluginInstall = (name) => `/plugin install ${name}@${MARKET_NAME}`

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
    <a href="/marketplace">Marketplace</a>
    <a href="${GH}">GitHub</a>
  </nav>
</header>
<div class="ruler" aria-hidden="true"></div>
`

// Header for pages other than the index: the in-page anchors point back to the index.
const subHeader = header.replace('href="#skills"', 'href="/#skills"').replace('href="#install"', 'href="/#install"')

const footer = `<footer class="foot">
  <p>Made by <a href="https://timurisa.com">Timur Isachenko</a>. Source on <a href="${GH}">github.com/isatimur</a>. For agents: <a href="/llms.txt">llms.txt</a> and <a href="/skills.json">skills.json</a>.</p>
</footer>
`

// Card image: WebP at 400 and 640 px, JPEG fallback. tools/thumbs.mjs writes all three.
const CARD_SIZES = '(min-width: 1040px) 400px, (min-width: 720px) 46vw, 92vw'
const thumb = (name, sizes, attrs) => `<picture><source type="image/webp" srcset="/thumbs/${name}-400.webp 400w, /thumbs/${name}.webp 640w" sizes="${sizes}"><img src="/thumbs/${name}.jpg" width="640" height="320" ${attrs}decoding="async" alt=""></picture>`

// Drawn arrow for outbound links; same stroke as the brand mark.
const arrow = '<svg class="out" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 9 9 3M4 3h5v5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>'

// "New" marks the latest batch: skills made within 3 days of the newest one.
const newest = Math.max(...products.map((p) => Date.parse(p.created)))
const isNew = (p) => newest - Date.parse(p.created) < 3 * 864e5
const page = (p) => `/skill/${p.name}`
const newTag = (p) => (isNew(p) ? '<span class="new">New</span>' : '')

const copyBtn = (cmd, name, lines) => `<button class="copy" type="button" data-cmd="${esc(cmd)}" data-name="${esc(name)}" aria-label="Copy install command for ${esc(name)}"><code>${lines.map((l) => `<span>${esc(l)}</span>`).join(' ')}</code><span class="copy-state" aria-hidden="true">Copy</span></button>`

function card(p) {
  const c = seen.get(p.name)
  const hay = [p.name, p.description, ...(p.topics || []), c.name, ...pointedAt.get(p.name)].join(' ').toLowerCase()
  return `<li class="plate" data-search="${esc(hay)}">
  <a class="plate-img" href="${page(p)}" tabindex="-1" aria-hidden="true">${thumb(p.name, CARD_SIZES, 'loading="lazy" ')}</a>
  <div class="plate-body">
    <h3><a href="${page(p)}">${esc(p.name)}</a>${newTag(p)}</h3>
    <p>${esc(tagline(p))}</p>
    ${copyBtn(`npx skills add isatimur/${p.name}`, p.name, ['npx skills add', `isatimur/${p.name}`])}
  </div>
</li>`
}

// One page per skill: the picture, the full description and every way to install it.
function skillPage(p) {
  const c = seen.get(p.name)
  const site = `https://isatimur.github.io/${p.name}/`
  const repo = `${GH}/${p.name}`
  // The rest of the description after the tagline, minus the boilerplate the install section already says.
  const rest = p.description.replace(/^Agent skill[^:]*:\s*/i, '').split(/(?<=[.!?])\s+/).slice(1)
    .filter((s) => !/agent skill|zero-dependency/i.test(s)).join(' ')
  const pairs = pairsOf(p)
  const also = alsoOf(p)
  const paired = new Set(pairs.map((x) => x.p.name))
  const more = c.items.filter((n) => n !== p.name && !paired.has(n)).slice(0, 4).map((n) => byName.get(n))
  const pairItem = ({ p: q, why: w }) => `<li class="pair">
        <a class="pair-img" href="${page(q)}" tabindex="-1" aria-hidden="true">${thumb(q.name, '(min-width: 720px) 160px, 30vw', 'loading="lazy" ')}</a>
        <div><h3><a href="${page(q)}">${esc(q.name)}</a></h3><p>Use it when ${esc(w)}.</p>
        ${copyBtn(pluginInstall(q.name), q.name, ['/plugin install', `${q.name}@${MARKET_NAME}`])}</div>
      </li>`
  const alsoItem = (a) => `<li class="pair pair-out">
        <div><h3><a href="https://github.com/${esc(a.repo)}">${esc(a.skill)}${arrow}</a></h3><p class="by">from ${esc(a.repo)}</p><p>Use it when ${esc(a.why)}.</p>
        ${copyBtn(alsoInstall(a), a.skill, ['npx skills add', a.repo, `--skill ${a.skill}`])}</div>
      </li>`
  const topics = (p.topics || []).filter((t) => !/^(agent-skills|claude-code|claude-skill|mcp)$/.test(t))
  const box = (h, text, cmd, lines) => `<article class="box"><h3>${h}</h3><p>${text}</p>${copyBtn(cmd, p.name, lines)}</article>`
  return head(
    `${p.name}: ${tagline(p).replace(/\.$/, '')} | Artifacts`,
    `${tagline(p)} An open-source agent skill and zero-dependency CLI.`,
    page(p),
    `<meta name="twitter:image" content="${site}og.png">\n`
  ).replace(`${SITE}/og.png`, `${site}og.png`) + `<body>
<a class="skip" href="#main">Skip to the skill</a>
${subHeader}
<main id="main" class="skill">
  <p class="crumb"><a href="/">All skills</a> / <a href="/#c=${c.slug}">${esc(c.name)}</a></p>
  <div class="skill-head">
    <div>
      <h1>${esc(p.name)}${newTag(p)}</h1>
      <p class="lede">${esc(tagline(p))}</p>
      ${rest ? `<p class="sub">${esc(rest)}</p>` : ''}
      <p class="cta"><a class="btn" href="${site}">See examples${arrow}</a><a class="btn btn-quiet" href="${repo}">Source on GitHub${arrow}</a></p>
      ${topics.length ? `<ul class="topics" aria-label="Topics">${topics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    </div>
    <a class="skill-shot" href="${site}" tabindex="-1" aria-hidden="true">${thumb(p.name, '(min-width: 1040px) 640px, 92vw', '')}</a>
  </div>
  <section class="install skill-install" aria-labelledby="install-h">
    <h2 id="install-h">Install ${esc(p.name)}</h2>
    <div class="install-grid">
      ${box('Claude Code plugin', 'Add the Artifacts marketplace once. Then install the skill from it.', `${marketAdd}\n${pluginInstall(p.name)}`, [marketAdd, pluginInstall(p.name)])}
      ${box('skills.sh', 'Add the skill to any agent that reads skills.', `npx skills add isatimur/${p.name}`, ['npx skills add', `isatimur/${p.name}`])}
      ${box('Node CLI', 'Run it straight from GitHub. It has no dependencies.', `npx github:isatimur/${p.name} help`, [`npx github:isatimur/${p.name}`, 'help'])}
    </div>
  </section>
  <section class="pairs" aria-labelledby="pairs-h">
    <header class="group-head"><h2 id="pairs-h">Pairs well with</h2><p>When the job grows past ${esc(p.name)}, these pick it up. Your agent knows them too: each SKILL.md lists them.</p></header>
    <ul class="pair-list">
      ${pairs.map(pairItem).join('\n      ')}
    </ul>
${also.length ? `    <h3 class="pairs-sub">From other collections</h3>
    <ul class="pair-list">
      ${also.map(alsoItem).join('\n      ')}
    </ul>
` : ''}  </section>
  <section class="more" aria-labelledby="more-h">
    <header class="group-head"><h2 id="more-h">More in ${esc(c.name)}</h2><p><a href="/#c=${c.slug}">All ${c.items.length}</a></p></header>
    <ul class="grid">
${more.map(card).join('\n')}
    </ul>
  </section>
</main>
${footer}
<p class="sr-only" id="announce" role="status" aria-live="polite"></p>
<script src="/app.js" defer></script>
</body>
</html>
`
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
      <p>Add the Artifacts marketplace once. Then install any skill from it.</p>
      <pre><code>${marketAdd}
${pluginInstall(demo)}</code></pre>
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

// Our products that point to a collection, in catalogue order.
const pairedFrom = (repo) => categories.flatMap((c) => c.items).filter((n) => alsoOf(byName.get(n)).some((a) => a.repo === repo))

// Marketplace: the site as one Claude Code plugin marketplace, then skill collections by other authors.
const marketPage = head(
  'Marketplace: all Artifacts skills in Claude Code | Artifacts',
  `Add Artifacts to Claude Code as one plugin marketplace and install any of the ${total} skills. Plus ${market.length} skill collections by other authors.`,
  '/marketplace'
) + `<body>
<a class="skip" href="#main">Skip to the marketplace</a>
${subHeader.replace('href="/marketplace"', 'href="/marketplace" aria-current="page"')}
<main id="main" class="skill market">
  <p class="crumb"><a href="/">All skills</a> / Marketplace</p>
  <h1>Marketplace</h1>
  <p class="lede">Artifacts is one Claude Code plugin marketplace. Add it once, then install any of the ${total} skills.</p>
  <section class="install skill-install market-add" aria-labelledby="add-h">
    <h2 id="add-h">Add the marketplace</h2>
    <div class="install-grid">
      <article class="box"><h3>From GitHub</h3><p>Run in Claude Code. Then browse it with <code>/plugin</code>.</p>${copyBtn(marketAdd, MARKET_NAME, [marketAdd])}</article>
      <article class="box"><h3>Install a skill</h3><p>Swap in any skill name from the catalogue.</p>${copyBtn(pluginInstall('menu-md'), 'menu-md', [pluginInstall('menu-md')])}</article>
      <article class="box"><h3>From the site</h3><p>This site serves the same manifest.</p>${copyBtn(`/plugin marketplace add ${SITE}/marketplace.json`, MARKET_NAME, [`/plugin marketplace add ${SITE}/marketplace.json`])}</article>
    </div>
  </section>
  <h2 class="market-h">Collections by other authors</h2>
  <p class="sub">Skill collections we use alongside ours. Each installs with one command. To add one skill from it, add <code>--skill &lt;name&gt;</code> to the command.</p>
  <ul class="market-list">
${market.map((m) => `    <li class="market-item">
      <div>
        <h3><a href="https://github.com/${esc(m.repo)}">${esc(m.repo)}${arrow}</a></h3>
        <p class="by">by ${esc(m.author)}</p>
        <p>${esc(m.about)}</p>
        <ul class="topics" aria-label="Skills we use from ${esc(m.repo)}">${m.picks.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
        ${pairedFrom(m.repo).length ? `<p class="paired-from">Pairs with ${pairedFrom(m.repo).map((n) => `<a href="${page(byName.get(n))}">${esc(n)}</a>`).join(', ')}</p>` : ''}
      </div>
      ${copyBtn(`npx skills add ${m.repo}`, m.repo, ['npx skills add', m.repo])}
    </li>`).join('\n')}
  </ul>
</main>
${footer}
<p class="sr-only" id="announce" role="status" aria-live="polite"></p>
<script src="/app.js" defer></script>
</body>
</html>
`

const notFound = head('Page not found | Artifacts', 'This page does not exist.', '/404.html', '<meta name="robots" content="noindex">\n') + `<body>
${subHeader}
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
writeFileSync(join(dist, 'marketplace.html'), marketPage)

// The Claude Code plugin marketplace manifest: every product, sourced from its own GitHub repository.
const pluginMarket = {
  $schema: 'https://json.schemastore.org/claude-code-marketplace-manifest.json',
  name: MARKET_NAME,
  owner: { name: 'Timur Isachenko', url: GH },
  description: `${total} open-source agent skills that turn Markdown or YAML into printable documents. Catalogue: ${SITE}`,
  plugins: categories.flatMap((c) => c.items.map((n) => {
    const p = byName.get(n)
    return {
      name: p.name, description: tagline(p), source: { source: 'github', repo: `isatimur/${p.name}` },
      homepage: `https://isatimur.github.io/${p.name}/`, category: c.slug, keywords: p.topics || [],
    }
  })),
}
for (const pl of pluginMarket.plugins) if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(pl.name) || !pl.description.trim()) throw new Error(`Bad plugin entry: ${pl.name}`)
const pluginMarketJson = JSON.stringify(pluginMarket, null, 2) + '\n'
writeFileSync(join(dist, 'marketplace.json'), pluginMarketJson)
// GitHub serves the committed root copy. Locally the build refreshes it; on Vercel a stale copy fails the deploy.
const rootManifest = join(root, '.claude-plugin/marketplace.json')
if (process.env.VERCEL) {
  if (!existsSync(rootManifest) || readFileSync(rootManifest, 'utf8') !== pluginMarketJson) throw new Error('.claude-plugin/marketplace.json is stale: run node build.mjs and commit it')
} else {
  mkdirSync(join(root, '.claude-plugin'), { recursive: true })
  writeFileSync(rootManifest, pluginMarketJson)
}
mkdirSync(join(dist, 'skill'), { recursive: true })
for (const p of products) writeFileSync(join(dist, 'skill', `${p.name}.html`), skillPage(p))

// Machine-readable index, so an agent can pick the right skill for a task.
const entries = categories.flatMap((c) => c.items.map((n) => {
  const p = byName.get(n)
  return {
    name: p.name, category: c.name, summary: tagline(p), topics: p.topics || [],
    site: `https://isatimur.github.io/${p.name}/`, repo: `${GH}/${p.name}`, page: `${SITE}${page(p)}`,
    install: {
      skills: `npx skills add isatimur/${p.name}`,
      claudePlugin: [marketAdd, pluginInstall(p.name)],
      cli: `npx github:isatimur/${p.name} help`,
    },
    related: pairsOf(p).map(({ p: q, why: w }) => ({ name: q.name, when: w, page: `${SITE}${page(q)}` })),
    alsoFrom: alsoOf(p).map((a) => ({ repo: a.repo, skill: a.skill, when: a.why, install: alsoInstall(a) })),
  }
}))
writeFileSync(join(dist, 'skills.json'), JSON.stringify({ name: 'Artifacts', site: SITE, count: total, skills: entries }, null, 2) + '\n')

const llms = `# Artifacts

> ${total} open-source agent skills. Each one turns Markdown or YAML into a printable document (HTML, print to PDF). Each skill is a Claude Code plugin, a skills.sh skill and a zero-dependency Node CLI.

Pick the skill whose summary matches the user's document, then install it:
- Any agent that reads skills: \`npx skills add isatimur/<name>\`
- Claude Code: \`${marketAdd}\` once, then \`${pluginInstall('<name>')}\`
- No install: \`npx github:isatimur/<name> help\`

The same list as JSON: ${SITE}/skills.json. Each entry there also says when to reach for each paired skill.

${categories.map((c) => `## ${c.name}\n\n${c.items.map((n) => `- [${n}](https://isatimur.github.io/${n}/): ${tagline(byName.get(n))} Pairs with ${pairsOf(byName.get(n)).map((x) => x.p.name).join(', ')}.`).join('\n')}`).join('\n\n')}

## Collections by other authors

${market.map((m) => `- [${m.repo}](https://github.com/${m.repo}) by ${m.author}: ${m.about} Install: \`npx skills add ${m.repo}\``).join('\n')}
`
writeFileSync(join(dist, 'llms.txt'), llms)

writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`)
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}/</loc></url><url><loc>${SITE}/marketplace</loc></url>${products.map((p) => `<url><loc>${SITE}${page(p)}</loc></url>`).join('')}</urlset>\n`)
console.log(`Built ${total} products in ${categories.length} categories -> dist/`)
