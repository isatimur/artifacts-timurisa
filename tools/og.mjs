// Renders public/og.png (1200x630) from tools/og.html with the current product count.
// Run locally after adding products: npm run og. Needs Playwright (set PLAYWRIGHT_PATH or install it).
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')

const count = JSON.parse(readFileSync(join(root, 'data/products.json'), 'utf8')).length
const page = join(root, 'tools/.og-render.html')
writeFileSync(page, readFileSync(join(root, 'tools/og.html'), 'utf8').replaceAll('{{COUNT}}', String(count)))
const browser = await chromium.launch()
try {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await tab.goto(pathToFileURL(page).href, { waitUntil: 'networkidle' })
  await tab.evaluate(() => document.fonts.ready)
  await tab.screenshot({ path: join(root, 'public/og.png') })
} finally {
  await browser.close()
  rmSync(page, { force: true })
}
console.log(`Wrote public/og.png for ${count} skills`)
