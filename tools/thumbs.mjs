// Regenerates the card images in public/thumbs from ~/Dev/<name>/site/og.png:
//   <name>.jpg      640 px JPEG, the fallback
//   <name>.webp     640 px WebP
//   <name>-400.webp 400 px WebP, for small screens
// Run locally only (macOS sips + cwebp). The images are committed, so Vercel needs neither tool.
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public/thumbs')
const products = JSON.parse(readFileSync(join(root, 'data/products.json'), 'utf8'))
mkdirSync(out, { recursive: true })
for (const { name } of products) {
  const src = join(homedir(), 'Dev', name, 'site/og.png')
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '70', '--resampleWidth', '640',
    src, '--out', join(out, `${name}.jpg`)], { stdio: 'ignore' })
  for (const [w, file] of [[640, `${name}.webp`], [400, `${name}-400.webp`]]) {
    execFileSync('cwebp', ['-quiet', '-q', '74', '-m', '6', '-resize', String(w), '0', src, '-o', join(out, file)])
  }
}
console.log(`Wrote ${products.length * 3} images for ${products.length} products`)
