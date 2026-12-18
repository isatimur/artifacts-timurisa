// Filter, search and copy. No dependencies. The page works without this file.
// Loaded as a module; the tests import forms and has, so the page code runs only where there is a document.

// A term matches as typed or as its singular, so "menus", "boxes" and "parties" find menu, box and party.
// A double s stays ("glass", "pass"), and a derived form needs 3 letters, so short terms match only as typed.
export const forms = (t) => [t, t.replace(/ies$/, 'y'), t.replace(/(ch|sh|x|ss)es$/, '$1'), t.replace(/([^s])s$/, '$1')]
export const has = (hay, t) => forms(t).some((f, i) => (i === 0 || f.length > 2) && hay.includes(f))

if (typeof document !== 'undefined') (() => {
  const q = document.getElementById('q')
  // Skill pages have copy buttons but no search.
  if (q) {
  const chips = [...document.querySelectorAll('.chip')]
  const groups = [...document.querySelectorAll('.group')]
  const count = document.getElementById('count')
  const empty = document.getElementById('empty')
  const reset = document.getElementById('reset')
  const plates = [...document.querySelectorAll('.plate')]
  const total = plates.length
  const slugs = new Set(chips.map((c) => c.dataset.cat))
  const state = { cat: 'all', q: '' }

  function readHash() {
    const p = new URLSearchParams(location.hash.replace(/^#/, ''))
    const cat = p.get('c')
    state.cat = cat && slugs.has(cat) ? cat : 'all'
    state.q = p.get('q') || ''
  }

  function writeHash() {
    const p = new URLSearchParams()
    if (state.cat !== 'all') p.set('c', state.cat)
    if (state.q) p.set('q', state.q)
    const h = p.toString()
    history.replaceState(null, '', h ? '#' + h : location.pathname + location.search)
  }

  function apply() {
    const terms = state.q.toLowerCase().split(/\s+/).filter(Boolean)
    let shown = 0
    for (const g of groups) {
      const inCat = state.cat === 'all' || g.dataset.cat === state.cat
      let any = 0
      for (const li of g.querySelectorAll('.plate')) {
        const ok = inCat && terms.every((t) => has(li.dataset.search, t))
        li.hidden = !ok
        if (ok) any++
      }
      g.hidden = any === 0
      shown += any
    }
    for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.cat === state.cat))
    empty.hidden = shown !== 0
    count.textContent = `Showing ${shown} of ${total} skills.`
    if (q.value !== state.q) q.value = state.q
  }

  const bar = document.querySelector('.chipbar')
  const catalogue = document.getElementById('catalogue')
  chips.forEach((c) => c.addEventListener('click', () => {
    state.cat = c.dataset.cat
    writeHash(); apply()
    c.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    // From deep in the list, a new filter starts the visitor at the top of its results.
    if (catalogue.getBoundingClientRect().top < bar.offsetHeight) {
      scrollTo({ top: scrollY + catalogue.getBoundingClientRect().top - bar.offsetHeight })
    }
  }))
  // Shadow under the category row only while it floats over the plates.
  new IntersectionObserver(([e]) => bar.classList.toggle('is-stuck', e.intersectionRatio < 1),
    { threshold: 1, rootMargin: '-1px 0px 0px 0px' }).observe(bar)
  // "/" jumps to search, as on most catalogues.
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.target.closest('input, textarea, [contenteditable]')) return
    e.preventDefault(); q.focus(); q.select()
  })
  q.addEventListener('input', () => {
    state.q = q.value.trim()
    writeHash(); apply()
  })
  reset.addEventListener('click', () => {
    state.cat = 'all'; state.q = ''
    writeHash(); apply(); q.focus()
  })
  addEventListener('hashchange', () => { readHash(); apply() })
  readHash(); apply()
  }

  // Copy buttons
  const announce = document.getElementById('announce')
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      const t = document.createElement('textarea')
      t.value = text
      t.setAttribute('readonly', '')
      t.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
      document.body.appendChild(t)
      t.select()
      let ok = false
      try { ok = document.execCommand('copy') } catch { ok = false }
      t.remove()
      return ok
    }
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('.copy')
    if (!b) return
    const label = b.querySelector('.copy-state')
    const ok = await copy(b.dataset.cmd)
    label.textContent = ok ? 'Copied' : 'Press Ctrl+C'
    b.classList.toggle('is-copied', ok)
    announce.textContent = ok ? `Copied install command for ${b.dataset.name}` : 'Copy failed'
    clearTimeout(b._t)
    b._t = setTimeout(() => {
      label.textContent = 'Copy'
      b.classList.remove('is-copied')
    }, 2000)
  })
})()
