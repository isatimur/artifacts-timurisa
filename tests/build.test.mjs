import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('..', import.meta.url))
let dir

// The build writes dist/ and the root manifest, so it runs in a copy of the repo.
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'artifacts-build-'))
  for (const p of ['build.mjs', 'package.json', 'data', 'lib', 'src', 'tools', 'public', '.claude-plugin']) cpSync(join(repo, p), join(dir, p), { recursive: true })
})
after(() => rmSync(dir, { recursive: true, force: true }))

const run = (args, cwd = dir) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' })

test('the build passes and publishes the pairings', () => {
  const r = run(['build.mjs'])
  assert.equal(r.status, 0, r.stderr)
  const skills = JSON.parse(readFileSync(join(dir, 'dist/skills.json'), 'utf8')).skills
  const menu = skills.find((s) => s.name === 'menu-md')
  assert.equal(menu.related.length, 3)
  assert.ok(menu.related.every((x) => x.name && x.when && x.page.endsWith(`/skill/${x.name}`)))
  const poster = skills.find((s) => s.name === 'poster-md')
  assert.equal(poster.alsoFrom[0].install, 'npx skills add coreyhaines31/marketingskills --skill social-content')
  const llms = readFileSync(join(dir, 'dist/llms.txt'), 'utf8')
  assert.match(llms, /^- \[menu-md\]\(.+\): .+\. Pairs with nutrition-md, tasting-md, sign-md\.$/m)
  const page = readFileSync(join(dir, 'dist/skill/menu-md.html'), 'utf8')
  assert.match(page, /Pairs well with/)
  assert.match(page, /Use it when the dishes need nutrition facts labels\./)
  const index = readFileSync(join(dir, 'dist/index.html'), 'utf8')
  const checklist = index.match(/<li class="plate" data-search="([^"]*)">\s*<a class="plate-img" href="\/skill\/checklist-md"/)
  assert.ok(checklist && checklist[1].includes('packing list'), 'checklist-md is found by "packing list"')
  assert.match(readFileSync(join(dir, 'dist/marketplace.html'), 'utf8'), /Pairs with <a href="\/skill\/sciposter-md">/)
})

test('a broken related.json fails the build', () => {
  const file = join(dir, 'data/related.json')
  const good = readFileSync(file, 'utf8')
  try {
    const r = JSON.parse(good)
    delete r['menu-md'].pairs['sign-md']
    writeFileSync(file, JSON.stringify(r))
    const out = run(['build.mjs'])
    assert.notEqual(out.status, 0)
    assert.match(out.stderr, /menu-md needs exactly 3 pairs/)
  } finally {
    writeFileSync(file, good)
  }
})

test('the SKILL.md tool writes, then --check passes; a stale file fails --check', () => {
  const repos = join(dir, 'repos')
  const names = Object.keys(JSON.parse(readFileSync(join(dir, 'data/related.json'), 'utf8')))
  for (const [i, n] of names.entries()) {
    const where = i % 2 ? join(repos, n) : join(repos, n, 'skills', n)
    mkdirSync(where, { recursive: true })
    writeFileSync(join(where, 'SKILL.md'), `---\nname: ${n}\n---\n\n# ${n}\n\n## Rules\n\n- Ask.\n`)
  }
  assert.equal(run(['tools/related-skill-md.mjs', repos, '--check']).status, 1)
  const w = run(['tools/related-skill-md.mjs', repos])
  assert.equal(w.status, 0, w.stderr)
  assert.match(w.stdout, new RegExp(`Updated: ${names.length} of ${names.length}`))
  assert.equal(run(['tools/related-skill-md.mjs', repos, '--check']).status, 0)
  const menu = readFileSync(join(repos, 'menu-md', 'skills', 'menu-md', 'SKILL.md'), 'utf8')
  assert.match(menu, /## Rules\n\n- Ask\.\n\n## Related skills\n/)
})

test('the SKILL.md tool writes nothing when a repo is missing', () => {
  const repos = join(dir, 'partial')
  mkdirSync(join(repos, 'menu-md'), { recursive: true })
  writeFileSync(join(repos, 'menu-md', 'SKILL.md'), '# menu-md\n')
  const r = run(['tools/related-skill-md.mjs', repos])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /Nothing written/)
  assert.equal(readFileSync(join(repos, 'menu-md', 'SKILL.md'), 'utf8'), '# menu-md\n')
})
