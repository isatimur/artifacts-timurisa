// Writes the "## Related skills" section of each product's SKILL.md from data/related.json.
// Run: node tools/related-skill-md.mjs <dir-with-product-repos> [--check]
// Each repo is <dir>/<name>; its SKILL.md is skills/<name>/SKILL.md or SKILL.md.
// It finds every file before it writes any. --check writes nothing and exits 1 when any SKILL.md is stale.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { section, apply, validateRelated } from '../lib/related.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'))
const [base, flag] = process.argv.slice(2)
if (!base || (flag && flag !== '--check')) {
  console.error('usage: node tools/related-skill-md.mjs <dir-with-product-repos> [--check]')
  process.exit(2)
}
const check = flag === '--check'
const related = read('data/related.json')
validateRelated(related, read('data/products.json'), read('data/marketplace.json'))

const files = Object.keys(related).map((name) => [name, [join(base, name, 'skills', name, 'SKILL.md'), join(base, name, 'SKILL.md')].find(existsSync)])
const missing = files.filter(([, f]) => !f).map(([n]) => n)
if (missing.length) {
  console.error(`No SKILL.md under ${base} for: ${missing.join(', ')}. Nothing written.`)
  process.exit(1)
}

let changed = 0
for (const [name, file] of files) {
  const md = readFileSync(file, 'utf8')
  const out = apply(md, section(name, related[name]))
  if (out === md) continue
  changed++
  if (check) console.log(`stale: ${file}`)
  else writeFileSync(file, out)
}
console.log(`${check ? 'Stale' : 'Updated'}: ${changed} of ${files.length}`)
if (check && changed) process.exit(1)
