// Regenerates public/thumbs/*.jpg from ~/Dev/<name>/site/og.png with macOS sips.
// Run locally only. The thumbs are committed, so Vercel never needs sips.
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const products = JSON.parse(readFileSync(join(root, 'data/products.json'), 'utf8'))
mkdirSync(join(root, 'public/thumbs'), { recursive: true })
for (const { name } of products) {
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '70', '--resampleWidth', '640',
    join(homedir(), 'Dev', name, 'site/og.png'), '--out', join(root, 'public/thumbs', `${name}.jpg`)], { stdio: 'ignore' })
}
console.log(`Wrote ${products.length} thumbs`)
