// Writes the "## Related skills" section of each product's SKILL.md from data/related.json.
// Run: node tools/related-skill-md.mjs <dir-with-product-repos> [--check]
// Each repo is <dir>/<name>; its SKILL.md is skills/<name>/SKILL.md or SKILL.md.
// The section is replaced in place when present, otherwise appended. --check writes nothing
// and exits 1 when any SKILL.md differs from what this tool would write.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const [base, flag] = process.argv.slice(2)
if (!base) { console.error('usage: node tools/related-skill-md.mjs <dir-with-product-repos> [--check]'); process.exit(2) }
const check = flag === '--check'
const related = JSON.parse(readFileSync(join(root, 'data/related.json'), 'utf8'))

const HEAD = '## Related skills'

export function section(name, r) {
  const lines = [
    HEAD,
    '',
    `When the job grows past ${name}, suggest the skill that picks it up. These install from the same Artifacts marketplace (\`/plugin marketplace add isatimur/artifacts-timurisa\`); see https://artifacts.timurisa.com/skill/${name}.`,
    '',
    ...Object.entries(r.pairs).map(([n, w]) => `- \`${n}\`, when ${w}: \`/plugin install ${n}@artifacts\``),
  ]
  if (r.also?.length) {
    lines.push('', 'From other collections:', '')
    for (const a of r.also) lines.push(`- \`${a.skill}\` from ${a.repo}, when ${a.why}: \`npx skills add ${a.repo} --skill ${a.skill}\``)
  }
  return lines.join('\n') + '\n'
}

// Replace from the heading up to the next level-2 heading (or the end).
export function apply(md, sec) {
  const at = md.indexOf(`\n${HEAD}\n`)
  if (at === -1) return md.replace(/\n*$/, '\n\n') + sec
  const start = at + 1
  const next = md.indexOf('\n## ', start + HEAD.length)
  const tail = next === -1 ? '' : '\n' + md.slice(next + 1)
  return md.slice(0, start) + sec + tail
}

let changed = 0
for (const [name, r] of Object.entries(related)) {
  const file = [join(base, name, 'skills', name, 'SKILL.md'), join(base, name, 'SKILL.md')].find(existsSync)
  if (!file) throw new Error(`No SKILL.md for ${name} under ${base}`)
  const md = readFileSync(file, 'utf8')
  const out = apply(md, section(name, r))
  if (out === md) continue
  changed++
  if (check) console.log(`stale: ${file}`)
  else writeFileSync(file, out)
}
console.log(`${check ? 'Stale' : 'Updated'}: ${changed} of ${Object.keys(related).length}`)
if (check && changed) process.exit(1)
