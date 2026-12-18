// Shared by build.mjs, tools/related-skill-md.mjs and the tests. Importing it has no side effects.

export const SITE = 'https://artifacts.timurisa.com'
export const MARKET_NAME = 'artifacts'
export const MARKET_REPO = 'isatimur/artifacts-timurisa'
export const marketAdd = `/plugin marketplace add ${MARKET_REPO}`
export const pluginInstall = (name) => `/plugin install ${name}@${MARKET_NAME}`
export const alsoInstall = (a) => `npx skills add ${a.repo} --skill ${a.skill}`

// A "why" completes "Use it when ..." on the site and "`x`, when ...:" in SKILL.md, so it must be
// one clean lowercase phrase with nothing that breaks a Markdown bullet.
function checkWhy(s, where) {
  if (typeof s !== 'string' || !s || s !== s.trim()) throw new Error(`${where}: "why" must be a non-empty phrase without outer spaces`)
  if (!/^[a-z]/.test(s)) throw new Error(`${where}: "why" must start with a lowercase letter`)
  if (/[.!?:;,]$/.test(s)) throw new Error(`${where}: "why" must not end with punctuation`)
  if (/[\r\n`|*_<>[\]]/.test(s)) throw new Error(`${where}: "why" must not contain line breaks or Markdown characters`)
}

// Throws on the first problem. Returns, per product, the "why" phrases other products give for it.
export function validateRelated(related, products, market) {
  const names = new Set(products.map((p) => p.name))
  const picks = new Map(market.map((m) => [m.repo, new Set(m.picks)]))
  if (!related || typeof related !== 'object' || Array.isArray(related)) throw new Error('related.json must be an object')
  for (const n of Object.keys(related)) if (!names.has(n)) throw new Error(`Unknown product in related: ${n}`)
  const pointedAt = new Map([...names].map((n) => [n, []]))
  for (const name of names) {
    const r = related[name]
    if (!r || typeof r !== 'object') throw new Error(`No related entry for ${name}`)
    for (const k of Object.keys(r)) if (k !== 'pairs' && k !== 'also') throw new Error(`related.${name} has unknown key ${k}`)
    const pairs = r.pairs && typeof r.pairs === 'object' && !Array.isArray(r.pairs) ? Object.keys(r.pairs) : []
    if (pairs.length !== 3) throw new Error(`related.${name} needs exactly 3 pairs`)
    for (const n of pairs) {
      if (n === name) throw new Error(`related.${name} pairs with itself`)
      if (!names.has(n)) throw new Error(`related.${name} pairs with unknown ${n}`)
      checkWhy(r.pairs[n], `related.${name}.${n}`)
      pointedAt.get(n).push(r.pairs[n])
    }
    if (r.also !== undefined && !Array.isArray(r.also)) throw new Error(`related.${name}.also must be a list`)
    const seenAlso = new Set()
    for (const a of r.also || []) {
      if (!a || typeof a !== 'object') throw new Error(`related.${name}.also has an entry that is not an object`)
      if (!picks.get(a.repo)?.has(a.skill)) throw new Error(`related.${name} names ${a.repo} ${a.skill}, which is not a marketplace pick`)
      const key = `${a.repo} ${a.skill}`
      if (seenAlso.has(key)) throw new Error(`related.${name} names ${key} twice`)
      seenAlso.add(key)
      checkWhy(a.why, `related.${name}.${a.skill}`)
    }
  }
  // Every product is someone's pair, so each one is reachable from another skill page and its SKILL.md.
  for (const [n, ws] of pointedAt) if (!ws.length) throw new Error(`No product pairs with ${n}`)
  return pointedAt
}

export const HEAD = '## Related skills'

// The "## Related skills" section of a product's SKILL.md.
export function section(name, r) {
  const lines = [
    HEAD,
    '',
    `When the job grows past ${name}, suggest the skill that picks it up. These install from the same Artifacts marketplace (\`${marketAdd}\`); see ${SITE}/skill/${name}.`,
    '',
    ...Object.entries(r.pairs).map(([n, w]) => `- \`${n}\`, when ${w}: \`${pluginInstall(n)}\``),
  ]
  if (r.also?.length) {
    lines.push('', 'From other collections:', '')
    for (const a of r.also) lines.push(`- \`${a.skill}\` from ${a.repo}, when ${a.why}: \`${alsoInstall(a)}\``)
  }
  return lines.join('\n') + '\n'
}

// Puts `sec` into `md`: replaces the existing section, or appends it. Headings inside fenced code
// do not count. The section ends at the next level-1 or level-2 heading or thematic break.
// Keeps the file's line endings; running it twice gives the same text.
export function apply(md, sec) {
  const eol = md.includes('\r\n') ? '\r\n' : '\n'
  const lines = md.split(/\r?\n/)
  if (lines.at(-1) === '') lines.pop()
  let fence = null
  let start = -1
  let end = lines.length
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^ {0,3}(`{3,}|~{3,})/)
    if (m) {
      if (!fence) fence = m[1]
      else if (m[1][0] === fence[0] && m[1].length >= fence.length) fence = null
      continue
    }
    if (fence) continue
    if (start === -1) {
      if (lines[i].trimEnd() === HEAD) start = i
    } else if (/^#{1,2}\s/.test(lines[i]) || /^ {0,3}([-*_])( *\1){2,} *$/.test(lines[i])) {
      end = i
      break
    }
  }
  const body = sec.replace(/\n+$/, '').split('\n')
  let out
  if (start === -1) {
    while (lines.length && lines.at(-1).trim() === '') lines.pop()
    out = lines.length ? [...lines, '', ...body] : body
  } else {
    const after = lines.slice(end)
    out = [...lines.slice(0, start), ...body, ...(after.length ? ['', ...after] : [])]
  }
  return out.join(eol) + eol
}
