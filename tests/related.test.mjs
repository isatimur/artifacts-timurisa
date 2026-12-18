import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validateRelated, section, apply, HEAD } from '../lib/related.mjs'

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'))
const products = read('products.json')
const market = read('marketplace.json')
const related = read('related.json')
const clone = () => structuredClone(related)

// Points every pair of `target` at some other product, so nothing pairs with it.
const unpair = (target) => (r) => {
  for (const [name, v] of Object.entries(r)) {
    if (!(target in v.pairs)) continue
    delete v.pairs[target]
    const spare = products.map((p) => p.name).find((n) => n !== name && n !== target && !(n in v.pairs))
    v.pairs[spare] = 'x y'
  }
}

test('the real related.json is valid and every product is someone\'s pair', () => {
  const pointedAt = validateRelated(related, products, market)
  assert.equal(pointedAt.size, products.length)
  for (const [n, ws] of pointedAt) assert.ok(ws.length > 0, n)
})

const bad = [
  ['2 pairs', (r) => { delete r['menu-md'].pairs['sign-md'] }, /exactly 3 pairs/],
  ['a self pair', (r) => { r['menu-md'].pairs = { 'menu-md': 'x y', 'recipe-md': 'x y', 'sign-md': 'x y' } }, /pairs with itself/],
  ['an unknown pair', (r) => { r['menu-md'].pairs = { 'nope-md': 'x y', 'recipe-md': 'x y', 'sign-md': 'x y' } }, /unknown nope-md/],
  ['an unknown product key', (r) => { r['nope-md'] = r['menu-md'] }, /Unknown product/],
  ['a missing product', (r) => { delete r['menu-md'] }, /No related entry for menu-md/],
  ['an unknown key', (r) => { r['menu-md'].extra = 1 }, /unknown key extra/],
  ['a full stop', (r) => { r['menu-md'].pairs['sign-md'] = 'the door needs a sign.' }, /punctuation/],
  ['a question mark', (r) => { r['menu-md'].pairs['sign-md'] = 'the door needs a sign?' }, /punctuation/],
  ['outer spaces', (r) => { r['menu-md'].pairs['sign-md'] = 'the door needs a sign ' }, /outer spaces/],
  ['a capital', (r) => { r['menu-md'].pairs['sign-md'] = 'The door needs a sign' }, /lowercase/],
  ['a backtick', (r) => { r['menu-md'].pairs['sign-md'] = 'the `door` needs a sign' }, /Markdown/],
  ['a line break', (r) => { r['menu-md'].pairs['sign-md'] = 'the door\nneeds a sign' }, /line breaks/],
  ['an outside skill that is not a pick', (r) => { r['menu-md'].also = [{ repo: 'MengTo/Skills', skill: 'nope', why: 'x y' }] }, /not a marketplace pick/],
  ['also that is not a list', (r) => { r['menu-md'].also = {} }, /must be a list/],
  ['an also entry that is not an object', (r) => { r['menu-md'].also = ['x'] }, /not an object/],
  ['a repeated outside skill', (r) => { const a = { repo: 'MengTo/Skills', skill: 'threejs', why: 'x y' }; r['menu-md'].also = [a, { ...a }] }, /twice/],
  ['a product nobody pairs with', unpair('tasting-md'), /No product pairs with tasting-md/],
]
for (const [name, mutate, message] of bad) {
  test(`validation rejects ${name}`, () => {
    const r = clone()
    mutate(r)
    assert.throws(() => validateRelated(r, products, market), message)
  })
}

const sec = section('menu-md', related['menu-md'])

test('section lists each pair with its install command', () => {
  assert.ok(sec.startsWith(`${HEAD}\n`))
  for (const n of Object.keys(related['menu-md'].pairs)) assert.match(sec, new RegExp(`- \`${n}\`, when .+: \`/plugin install ${n}@artifacts\``))
  const withAlso = section('poster-md', related['poster-md'])
  assert.match(withAlso, /From other collections:\n\n- `social-content` from coreyhaines31\/marketingskills, when .+: `npx skills add coreyhaines31\/marketingskills --skill social-content`/)
})

const count = (s) => s.split(HEAD).length - 1

test('apply appends once and is idempotent', () => {
  const once = apply('# menu-md\n\n## Rules\n\n- Ask.\n', sec)
  assert.equal(count(once), 1)
  assert.ok(once.endsWith('- Ask.\n\n' + sec))
  assert.equal(apply(once, sec), once)
})

test('apply replaces in place and keeps what follows', () => {
  const md = `# t\n\n${HEAD}\n\n- old\n\n## After\n\nkeep\n`
  const out = apply(md, sec)
  assert.equal(count(out), 1)
  assert.doesNotMatch(out, /- old/)
  assert.ok(out.endsWith(`\n\n## After\n\nkeep\n`))
  assert.equal(apply(out, sec), out)
})

test('apply finds the heading on the first line, with trailing spaces, and in CRLF files', () => {
  for (const md of [`${HEAD}\n\nold\n`, `# t\n\n${HEAD}   \n\nold\n`, `# t\r\n\r\n${HEAD}\r\n\r\nold\r\n`]) {
    const out = apply(md, sec)
    assert.equal(count(out), 1, JSON.stringify(md))
    assert.doesNotMatch(out, /old/)
    assert.equal(apply(out, sec), out)
  }
  const crlf = apply('# t\r\n\r\nbody\r\n', sec)
  assert.doesNotMatch(crlf.replace(/\r\n/g, ''), /\n/)
})

test('apply ignores headings inside fenced code', () => {
  const md = `# t\n\n\`\`\`md\n${HEAD}\necho hi\n## x\n\`\`\`\n\n~~~\n## y\n~~~\n`
  const out = apply(md, sec)
  assert.ok(out.startsWith(md.trimEnd()), 'the fenced blocks are untouched')
  assert.equal(apply(out, sec), out)
  const inside = apply(`# t\n\n${HEAD}\n\nold\n\n\`\`\`sh\n## not a heading\n\`\`\`\n\n## After\n`, sec)
  assert.doesNotMatch(inside, /not a heading/)
  assert.match(inside, /\n\n## After\n$/)
})

test('apply stops at a level-1 heading or a thematic break', () => {
  for (const tail of ['# Top', '---']) {
    const out = apply(`# t\n\n${HEAD}\n\nold\n\n${tail}\n\nkeep\n`, sec)
    assert.ok(out.endsWith(`\n\n${tail}\n\nkeep\n`), tail)
    assert.doesNotMatch(out, /old/)
  }
})
