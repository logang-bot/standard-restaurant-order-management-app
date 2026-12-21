/*
 * Demo app: order entry (Layout A), queue, duplicate warning, Undo, sold out,
 * ticket preview, Manage. No backend; state lives in memory and
 * Alt+Shift+R restores the seed without reloading.
 */
(function () {
  'use strict'
  const ES = window.ES
  const { formatMoney, formatTime, formatRelative, formatShortDate, formatDayMonth, businessDate, norm, escapeHtml: h } = window.FMT
  const $ = (id) => document.getElementById(id)
  // Options come from ?… or #… (WebKit drops the query string of file:// URLs).
  const params = new URLSearchParams(location.search.slice(1) + '&' + location.hash.slice(1))
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const ic = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`
  const MIN = 60000

  $('sprite').innerHTML = window.ICON_SPRITE

  // ---------------------------------------------------------------- state
  let D, ui
  function freshUi() {
    return {
      view: 'order', manageTab: 'items', manageCat: 'all',
      tab: 'popular', query: '',
      draft: { lines: [], customer: '' },
      qsearch: '', lastAdded: null, lastCommitted: null, flashId: null,
    }
  }
  function reset(silent) {
    D = window.DEMO_DATA.seed(Date.now())
    ui = freshUi()
    delete $('manageView').dataset.tab
    closeLayer({ instant: true }); hideToast(); hidePrintToast(); hideInfo()
    $('cust').value = ''; $('qsearch').value = ''; const ql = $('qlist'); ql.style.scrollBehavior = 'auto'; ql.scrollTop = 0; ql.style.scrollBehavior = ''
    if (params.get('preset') === 'compare') applyComparePreset()
    renderAll()
    if (!silent) showToast(ES.demo.reset, { ms: 1500 })
  }
  function applyComparePreset() {
    ui.draft.lines = [
      { itemId: 'beef-saltena', qty: 2, note: '' },
      { itemId: 'silpancho', qty: 1, note: 'sin cebolla' },
      { itemId: 'api-morado', qty: 1, note: '' },
    ]
    ui.draft.customer = 'Fernando'
    $('cust').value = 'Fernando'
  }

  const item = (id) => D.items[id]
  const cat = (id) => D.categories.find((c) => c.id === id)
  const emp = (id) => D.employees.find((e) => e.id === id)
  const me = () => emp(D.currentUser)
  const now = () => Date.now()

  // ---------------------------------------------------------------- header
  function renderHeader() {
    $('rname').textContent = D.settings.restaurant
    $('screenTitle').textContent = ui.view === 'order' ? ES.header.newOrder : ES.manage.title
    $('today').textContent = formatShortDate(businessDate(new Date(), D.settings.businessDayStartHour))
    $('manageBtn').innerHTML = ui.view === 'order' ? `${ic('settings')}<span>${ES.header.manage}</span>` : `${ic('arrow-left')}<span>${ES.manage.back}</span>`
    const u = me()
    $('userBtn').innerHTML = `<span class="avatar ${u.role === 'manager' ? 'mgr' : ''}">${initials(u.name)}</span>
      <span>${h(u.short)}</span><span class="role">· ${ES.roles[u.role]}</span>${ic('chevron-down', 'sm')}`
    $('orderView').hidden = ui.view !== 'order'
    $('manageView').hidden = ui.view !== 'manage'
    stackToasts() // toasts sit above the order bar only on the order screen
  }
  const initials = (name) => name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()

  // ---------------------------------------------------------------- pills + tiles
  function tabs() {
    const popular = { id: 'popular', name: ES.menu.popular, items: D.popular.map(item).filter((i) => i.active) }
    const cats = D.categories.map((c) => ({
      id: c.id, name: c.name, color: c.color,
      items: Object.values(D.items).filter((i) => i.cat === c.id && i.active).sort((a, b) => a.order - b.order),
    }))
    return [popular, ...cats]
  }

  function renderPills() {
    const searching = !!ui.query.trim()
    $('pills').innerHTML = tabs().map((t) => `
      <button class="pill ${t.id === ui.tab && !searching ? 'on' : ''}" data-tab="${t.id}" role="tab" type="button" style="--c:${t.color || 'transparent'}">
        ${t.id === 'popular' ? ic('star', 'star') : '<span class="dot"></span>'}
        <span>${h(t.name)}</span><span class="n">${t.items.length}</span>
      </button>`).join('') +
      `<div class="find ${searching ? 'active' : ''}">${ic('search')}<input id="q" placeholder="${ES.menu.findPlaceholder}" autocomplete="off" spellcheck="false"></div>`
    const q = $('q')
    q.value = ui.query
    q.oninput = () => { ui.query = q.value; syncPillState(); renderGrid('soft') }
    q.onkeydown = (e) => { if (e.key === 'Escape') { clearQuery(); q.blur() } }
    $('pills').querySelectorAll('.pill').forEach((b) => (b.onclick = () => {
      if (b.dataset.tab === ui.tab && !ui.query) return
      ui.tab = b.dataset.tab; ui.query = ''; renderPills(); switchGrid()
    }))
  }
  function syncPillState() {
    const searching = !!ui.query.trim()
    $('pills').querySelectorAll('.pill').forEach((p) => p.classList.toggle('on', !searching && p.dataset.tab === ui.tab))
    $('pills').querySelector('.find').classList.toggle('active', searching)
  }
  function clearQuery() { ui.query = ''; renderPills(); switchGrid() }

  function currentItems() {
    const q = norm(ui.query)
    if (q) return Object.values(D.items).filter((i) => i.active && norm(i.name).includes(q))
      .sort((a, b) => cat(a.cat).order - cat(b.cat).order || a.order - b.order)
    return tabs().find((t) => t.id === ui.tab).items
  }

  // Adaptive tiles (from the prototype): as big as the space allows, more columns when there are many.
  // Below MIN_TILE_H (px at 16px root) a two-line name, its price and the category label no longer
  // fit at the smallest name size, so the grid scrolls instead of shrinking the text.
  const MIN_TILE_H = 108
  function fit(n, W, H, u) {
    const g = 12 * u
    let best = null
    for (let c = 1; c <= 8; c++) {
      const w = (W - (c - 1) * g) / c
      if (w < 150 * u) break
      const rows = Math.ceil(n / c)
      let th = (H - (rows - 1) * g) / rows
      th = Math.min(th, 210 * u, w * 0.7)
      if (th >= MIN_TILE_H * u) {
        const score = th * Math.min(w, th * 1.9)
        if (!best || score > best.score) best = { c, h: th, score, scroll: false }
      }
    }
    if (!best) best = { c: Math.max(2, Math.floor((W + g) / (170 * u + g))), h: MIN_TILE_H * u, scroll: true }
    return best
  }

  // The new tiles replace the old ones at once (no blank frame) and settle in gently.
  function switchGrid() { renderGrid('swap') }

  function renderGrid(anim) {
    const grid = $('grid')
    grid.classList.remove('swap', 'soft')
    if (anim && !reduceMotion()) { void grid.offsetWidth; grid.classList.add(anim) }
    const items = currentItems()
    if (!items.length) {
      grid.style.gridTemplateColumns = '1fr'; grid.style.gridAutoRows = 'auto'
      const q = ui.query.trim()
      grid.innerHTML = q
        ? `<div class="empty"><b>${h(ES.menu.noMatch(q))}</b>${ES.menu.noMatchHint}
            <div><button class="btn ghost" data-act="as-cust" type="button">${ic('user-round')}${h(ES.menu.useAsCustomer(q))}</button></div></div>`
        : `<div class="empty"><b>${ES.menu.emptyCategory}</b>${ES.menu.emptyCategoryHint}</div>`
      // At a counter the usual slip is typing the customer's name before clicking Cliente.
      const asCust = grid.querySelector('[data-act="as-cust"]')
      if (asCust) asCust.onclick = () => {
        const cust = $('cust')
        cust.value = q; ui.draft.customer = q
        cust.classList.remove('missing'); cust.placeholder = ES.bar.customerPlaceholder
        clearQuery(); cust.focus()
      }
      return
    }
    const u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
    const f = fit(items.length, grid.clientWidth - 16 * u, grid.clientHeight - 22 * u, u) // minus the 0.5rem padding (room for the focus ring)
    grid.style.gap = 12 * u + 'px'
    grid.style.gridTemplateColumns = `repeat(${f.c}, minmax(0, 1fr))`
    grid.style.gridAutoRows = f.h + 'px'
    grid.style.overflowY = f.scroll ? 'auto' : 'hidden'
    // Names snap to the type scale (1.5 / 1.25 / 1.125rem) by tile height; the price is one step smaller.
    const nameRem = f.h >= 160 * u ? 1.5 : f.h >= 133 * u ? 1.25 : 1.125
    grid.style.setProperty('--fs', nameRem + 'rem')
    grid.style.setProperty('--fs-price', (nameRem === 1.5 ? 1.125 : 1) + 'rem')
    const showCat = ui.tab === 'popular' || !!ui.query.trim()
    grid.innerHTML = items.map((it, i) => {
      const line = ui.draft.lines.find((l) => l.itemId === it.id)
      const q = line ? line.qty : 0
      const c = cat(it.cat)
      return `<button type="button" class="tile ${q ? 'in' : ''} ${it.soldOut ? 'out' : ''}" data-id="${it.id}"
          style="--c:${c.color};--i:${Math.min(i, 16)}">
        ${it.soldOut ? `<span class="out-tag">${ic('circle-slash-2', 'sm')}${ES.menu.soldOut}</span>` : ''}
        ${q ? `<span class="qty ${it.id === ui.lastAdded ? 'bump' : ''}">${q}</span>` : ''}
        <span>${showCat ? `<span class="cat">${h(c.name)}</span>` : ''}<span class="name">${h(it.name)}</span></span>
        <span class="price">${formatMoney(it.price)}</span>
      </button>`
    }).join('')
    ui.lastAdded = null
    grid.querySelectorAll('.tile').forEach(wireTile)
  }

  function wireTile(b) {
    const id = b.dataset.id
    let timer = null, long = false
    b.addEventListener('click', () => {
      if (long) { long = false; return }
      if (item(id).soldOut) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return }
      addItem(id, 1)
    })
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); askSoldOut(id) })
    b.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return
      long = false
      timer = setTimeout(() => { long = true; askSoldOut(id) }, 500)
    })
    const cancel = () => clearTimeout(timer)
    b.addEventListener('pointerup', cancel); b.addEventListener('pointerleave', cancel); b.addEventListener('pointercancel', cancel)
  }

  // ---------------------------------------------------------------- order bar
  function addItem(id, d) {
    const lines = ui.draft.lines
    const line = lines.find((l) => l.itemId === id)
    if (line) line.qty += d
    else if (d > 0) lines.push({ itemId: id, qty: d, note: '' })
    ui.draft.lines = lines.filter((l) => l.qty > 0)
    ui.lastAdded = d > 0 ? id : null
    renderGrid(); renderBar(d > 0 && !line ? id : null)
  }

  const draftTotal = () => ui.draft.lines.reduce((s, l) => s + item(l.itemId).price * l.qty, 0)
  const draftCount = () => ui.draft.lines.reduce((s, l) => s + l.qty, 0)

  function renderBar(newId) {
    $('custLabel').textContent = ES.bar.customer
    const cust = $('cust')
    if (!cust.classList.contains('missing')) cust.placeholder = ES.bar.customerPlaceholder
    const lines = $('lines')
    if (!ui.draft.lines.length) {
      lines.innerHTML = `<span class="hint">${ic('hand-platter')}<span><span>${ES.bar.empty}</span><span class="sub">${ES.menu.soldOutHint}</span></span></span>`
    } else {
      lines.innerHTML = ui.draft.lines.map((l) => `
        <span class="chip ${l.itemId === newId ? 'flash' : ''}" data-id="${l.itemId}">
          <button class="cb" data-d="-1" type="button" title="${ES.bar.removeOne}" aria-label="${ES.bar.removeOne}">${ic('minus')}</button>
          <span class="lbl"><span><span class="q">${l.qty}×</span> ${h(item(l.itemId).name)}</span>${l.note ? `<span class="note">${ic('message-square-text', 'sm')}${h(l.note)}</span>` : ''}</span>
          <button class="cb" data-d="1" type="button" title="${ES.bar.addOne}" aria-label="${ES.bar.addOne}">${ic('plus')}</button>
          <button class="cb notebtn ${l.note ? 'has' : ''}" data-note type="button" title="${l.note ? ES.bar.editNote : ES.bar.addNote}" aria-label="${l.note ? ES.bar.editNote : ES.bar.addNote}">${ic(l.note ? 'message-square-text' : 'message-square-plus')}</button>
        </span>`).join('')
      lines.querySelectorAll('.chip').forEach((chip) => {
        const id = chip.dataset.id
        chip.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => addItem(id, +b.dataset.d)))
        chip.querySelector('[data-note]').onclick = (e) => openNote(id, e.currentTarget)
      })
    }
    const count = draftCount()
    $('linesLabel').innerHTML = `<span>${ES.bar.order}</span>${count ? `<span class="n">· ${ES.bar.items(count)}</span>` : ''}`
    $('regLabel').textContent = ''
    const reg = $('reg')
    reg.disabled = !count
    reg.innerHTML = count ? `${ES.bar.register(formatMoney(draftTotal()))}` : ES.bar.registerEmpty
    stackToasts() // the bar can grow a second row of chips; toasts stay above it
  }

  function openNote(id, anchor) {
    const line = ui.draft.lines.find((l) => l.itemId === id)
    const pop = openPopover(anchor, `
      <div class="notepop">
        <label for="noteIn">${h(item(id).name)}</label>
        <input id="noteIn" placeholder="${ES.bar.notePlaceholder}" autocomplete="off" spellcheck="false">
        <div class="sugs">${ES.bar.noteSuggestions.map((s) => `<button class="sug" type="button">${h(s)}</button>`).join('')}</div>
        <div class="acts">
          ${line.note ? `<button class="btn ghost" data-act="rm" type="button">${ES.bar.noteRemove}</button>` : ''}
          <button class="btn primary" data-act="save" type="button">${ic('check')}${ES.bar.noteSave}</button>
        </div>
      </div>`, { above: true, cls: 'notepop-wrap' })
    const input = pop.querySelector('#noteIn')
    input.value = line.note
    const mark = () => pop.querySelectorAll('.sug').forEach((s) => s.classList.toggle('on', norm(input.value).split(', ').includes(norm(s.textContent))))
    mark()
    input.oninput = mark
    pop.querySelectorAll('.sug').forEach((s) => (s.onclick = () => {
      const parts = input.value.split(',').map((p) => p.trim()).filter(Boolean)
      const k = parts.findIndex((p) => norm(p) === norm(s.textContent))
      if (k >= 0) parts.splice(k, 1); else parts.push(s.textContent)
      input.value = parts.join(', '); mark(); input.focus()
    }))
    const save = (v) => { line.note = v.trim(); closeLayer(); renderBar() }
    pop.querySelector('[data-act="save"]').onclick = () => save(input.value)
    const rm = pop.querySelector('[data-act="rm"]')
    if (rm) rm.onclick = () => save('')
    input.onkeydown = (e) => { if (e.key === 'Enter') save(input.value) }
    setTimeout(() => input.focus(), 0)
  }

  // ---------------------------------------------------------------- register, duplicates, undo
  const sig = (lines) => lines.map((l) => `${l.itemId}:${l.qty}`).sort().join('|')

  function findDuplicate(lines, name) {
    const s = sig(lines), n = norm(name)
    const win = D.settings.duplicateWindowMin * MIN
    return D.orders
      .filter((o) => o.status !== 'cancelled' && now() - o.at < win)
      .sort((a, b) => b.at - a.at)
      .find((o) => sig(o.lines) === s || norm(o.customer) === n)
  }

  function tryRegister() {
    if (!ui.draft.lines.length) return
    const cust = $('cust')
    const name = cust.value.trim()
    if (!name) {
      cust.classList.remove('missing'); void cust.offsetWidth; cust.classList.add('missing')
      cust.placeholder = ES.bar.customerMissing; cust.focus()
      return
    }
    const dup = findDuplicate(ui.draft.lines, name)
    if (dup) return showDuplicate(dup, name)
    commit(name)
  }

  function showDuplicate(dup, name) {
    const who = emp(dup.by).short
    const when = formatRelative(new Date(dup.at))
    const why = sig(dup.lines) === sig(ui.draft.lines)
      ? ES.duplicate.sameItems(dup.num, who, when)
      : ES.duplicate.sameName(dup.customer, dup.num, who, when)
    const dlg = openDialog(`
      <h2>${ic('triangle-alert')}${ES.duplicate.title}</h2>
      <p>${h(why)}</p>
      ${cardHtml(dup, { static: true })}
      <div class="acts">
        <button class="btn ghost" data-act="anyway" type="button">${ES.duplicate.anyway}</button>
        <button class="btn primary" data-act="show" type="button">${ic('eye')}${ES.duplicate.show}</button>
      </div>`)
    dlg.querySelector('[data-act="anyway"]').onclick = () => { closeLayer(); commit(name) }
    const show = dlg.querySelector('[data-act="show"]')
    show.onclick = () => {
      closeLayer()
      ui.qsearch = ''; $('qsearch').value = ''
      renderQueue(); flashCard(dup.id)
    }
    show.focus()
  }

  function commit(name) {
    const lines = ui.draft.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, note: l.note, name: item(l.itemId).name, price: item(l.itemId).price }))
    const o = {
      id: `o${D.nextNum}`, num: D.nextNum++, customer: name, lines, at: now(), by: D.currentUser,
      status: 'new', reason: '', total: lines.reduce((s, l) => s + l.price * l.qty, 0), changedAt: now(),
    }
    D.orders.push(o)
    ui.lastCommitted = o
    ui.draft = { lines: [], customer: '' }
    const cust = $('cust'); cust.value = ''; cust.classList.remove('missing')
    ui.query = ''; ui.tab = 'popular'; ui.qsearch = ''; $('qsearch').value = ''
    renderPills(); switchGrid(); renderBar(); renderQueue({ animate: true }); flashCard(o.id)
    showToast(ES.register.done(o.num, name), {
      ms: 8000, bar: true, icon: 'circle-check',
      action: { label: `${ic('undo-2')}${ES.register.undo}`, valid: () => o.status === 'new', run: () => undo(o) },
    })
    autoPrint(o)
  }

  // The ticket prints on Register without waiting for the undo window (design §5.6).
  // Its notice is separate from the order toast and ends on its own.
  let printTimer
  function autoPrint(o) {
    o.prints = (o.prints || 0) + 1
    const t = $('printToast')
    clearTimeout(printTimer)
    t.classList.remove('done')
    t.querySelector('use').setAttribute('href', '#i-printer')
    $('printMsg').textContent = ES.ticket.printing(o.num)
    t.classList.add('show')
    stackToasts()
    printTimer = setTimeout(() => {
      t.classList.add('done')
      t.querySelector('use').setAttribute('href', '#i-circle-check')
      $('printMsg').textContent = ES.ticket.printed(o.num)
      stackToasts()
      printTimer = setTimeout(hidePrintToast, 2500)
    }, 2200)
  }
  function hidePrintToast() { clearTimeout(printTimer); $('printToast').classList.remove('show'); stackToasts() }

  function undo(o) {
    if (o.status !== 'new') return
    o.status = 'cancelled'; o.reason = ES.register.undoReason; o.changedAt = now()
    ui.draft = { lines: o.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, note: l.note })), customer: o.customer }
    $('cust').value = o.customer
    ui.lastCommitted = null
    renderGrid(); renderBar(); renderQueue({ animate: true })
    showToast(ES.register.undone(o.num), { ms: 3500, icon: 'undo-2' })
  }

  // ---------------------------------------------------------------- queue
  const ACTIVE = ['new', 'preparing', 'ready']
  // How the active orders are grouped (Administrar → Ajustes). Oldest first inside each group.
  const QUEUE_GROUPS = { 'ready-first': ['ready', 'new', 'preparing'], 'new-first': ['new', 'preparing', 'ready'] }
  const groupRank = (status) => {
    const i = (QUEUE_GROUPS[D.settings.queueOrder] || QUEUE_GROUPS['ready-first']).indexOf(status)
    return i < 0 ? 99 : i
  }
  // "Siguiente" is the order to start next: the oldest New one, else the oldest Preparing, else the oldest Ready.
  function nextOrderId() {
    for (const st of ACTIVE) {
      const o = D.orders.filter((x) => x.status === st).sort((a, b) => a.at - b.at)[0]
      if (o) return o.id
    }
    return null
  }
  const NEXT = { new: 'preparing', preparing: 'ready', ready: 'delivered' }
  const NEXT_ICON = { new: 'chef-hat', preparing: 'circle-check', ready: 'hand-platter' }

  function queueOrders() {
    const q = norm(ui.qsearch).replace(/^#/, '')
    if (q) {
      return D.orders.filter((o) => (/^\d+$/.test(q) ? String(o.num) === q : norm(o.customer).includes(q)))
        .sort((a, b) => groupRank(a.status) - groupRank(b.status) || b.at - a.at)
        .map((o) => ({ o, fin: !ACTIVE.includes(o.status) }))
    }
    const active = D.orders.filter((o) => ACTIVE.includes(o.status))
      .sort((a, b) => groupRank(a.status) - groupRank(b.status) || a.at - b.at)
    const fin = D.orders.filter((o) => !ACTIVE.includes(o.status)).sort((a, b) => b.changedAt - a.changedAt).slice(0, 4)
    return [...active.map((o) => ({ o })), ...(fin.length ? [{ sep: true }] : []), ...fin.map((o) => ({ o, fin: true }))]
  }

  function linesHtml(o) {
    return `<ul class="c-lines">${o.lines.map((l) =>
      `<li><span class="q">${l.qty}×</span><span>${h(l.name)}</span>${l.note ? `<em>${h(l.note)}</em>` : ''}</li>`).join('')}</ul>`
  }

  function cardHtml(o, opts = {}) {
    const status = `<span class="badge st-${o.status}">${ES.queue.status[o.status]}</span>`
    const meta = `<span>${formatRelative(new Date(o.at))}</span><span>·</span><span>${h(ES.queue.by(emp(o.by).short))}</span>`
    if (opts.fin) {
      return `<article class="card fin ${o.status}" data-id="${o.id}" data-status="${o.status}">
        <div class="c-main">
          <div class="c-top"><span class="c-num">#${o.num}</span><span class="c-name">${h(o.customer)}</span>${status}</div>
          <div class="c-meta">${o.status === 'cancelled' ? h(o.reason) : meta}</div>
        </div>
        <button class="more-btn" data-more type="button" title="${ES.queue.more}" aria-label="${ES.queue.more}">${ic('ellipsis')}</button>
      </article>`
    }
    const active = ACTIVE.includes(o.status)
    return `<article class="card ${opts.next ? 'is-next' : ''} ${o.status}" ${opts.static ? '' : `data-id="${o.id}"`} data-status="${o.status}">
      ${opts.next ? `<span class="next-tag">${ES.queue.next}</span>` : ''}
      <div class="c-top"><span class="c-num">#${o.num}</span><span class="c-name">${h(o.customer)}</span>${status}</div>
      ${linesHtml(o)}
      <div class="c-meta">${meta}<span class="tot">${formatMoney(o.total)}</span></div>
      ${opts.static || !active ? '' : `<div class="c-acts">
        <button class="next-btn" data-next type="button">${ic(NEXT_ICON[o.status])}${ES.queue.action[o.status]}</button>
        <button class="more-btn" data-more type="button" title="${ES.queue.more}" aria-label="${ES.queue.more}">${ic('ellipsis')}</button>
      </div>`}
    </article>`
  }

  // renderQueue({ animate: true }) shows what changed: cards slide to their new place (FLIP),
  // new cards slide in, a status change pops the badge with a ring in the new colour, and
  // cards that leave the list fade out. Search typing and the 30 s refresh render instantly.
  function renderQueue(opts = {}) {
    $('qTitle').textContent = ES.queue.title
    $('qsearch').placeholder = ES.queue.searchPlaceholder
    const n = D.orders.filter((o) => ACTIVE.includes(o.status)).length
    $('qCount').textContent = ES.queue.activeCount(n)
    const list = $('qlist')
    const animate = !!opts.animate && !reduceMotion() && typeof list.animate === 'function'
    const before = new Map()
    const listBox = list.getBoundingClientRect()
    if (animate) {
      list.querySelectorAll('.card[data-id]').forEach((el) => before.set(el.dataset.id, {
        el, rect: el.getBoundingClientRect(), status: el.dataset.status, next: el.classList.contains('is-next'),
      }))
    }
    const rows = queueOrders()
    const nextId = ui.qsearch.trim() ? null : nextOrderId()
    list.innerHTML = rows.map((r) => {
      if (r.sep) return `<div class="q-sep">${ES.queue.finished}</div>`
      return cardHtml(r.o, { fin: r.fin, next: r.o.id === nextId })
    }).join('') || `<div class="q-empty">${ui.qsearch.trim() ? ES.queue.noMatch : ES.queue.empty}</div>`
    list.querySelectorAll('.card').forEach((el) => {
      const o = D.orders.find((x) => x.id === el.dataset.id)
      const nb = el.querySelector('[data-next]')
      if (nb) nb.onclick = () => advance(o)
      const mb = el.querySelector('[data-more]')
      if (mb) mb.onclick = (e) => openMore(o, e.currentTarget)
    })
    refreshToastAction()
    if (!animate) return

    const EASE = 'cubic-bezier(.2,.8,.2,1)'
    list.querySelectorAll('.card[data-id]').forEach((el) => {
      const b = before.get(el.dataset.id)
      if (!b) {
        el.animate([{ opacity: 0, transform: 'translateX(1.5rem) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: EASE })
        return
      }
      const r = el.getBoundingClientRect()
      const dy = b.rect.top - r.top
      if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: EASE })
      if (b.status !== el.dataset.status) { el.classList.remove('changed'); void el.offsetWidth; el.classList.add('changed') }
      const tag = el.querySelector('.next-tag')
      if (tag && !b.next) tag.animate([{ opacity: 0, transform: 'translateY(4px) scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 200, easing: EASE, fill: 'backwards' })
    })
    before.forEach((b, id) => {
      if (list.querySelector(`.card[data-id="${id}"]`)) return
      const ghost = b.el
      Object.assign(ghost.style, {
        position: 'absolute', margin: '0', pointerEvents: 'none', zIndex: '1',
        top: `${b.rect.top - listBox.top + list.scrollTop}px`, left: `${b.rect.left - listBox.left}px`, width: `${b.rect.width}px`,
      })
      list.appendChild(ghost)
      ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(1.5rem) scale(.96)' }], { duration: 320, easing: 'ease-in' })
        .onfinish = () => ghost.remove()
    })
  }

  // After a move the cards slide for 420 ms, and the card that slides under the pointer would take
  // the second click of a double-click. Next-step clicks are ignored for a moment after each move.
  const ADVANCE_LOCK_MS = 500
  let advanceLockUntil = 0
  function advance(o) {
    if (performance.now() < advanceLockUntil) return
    advanceLockUntil = performance.now() + ADVANCE_LOCK_MS
    const from = o.status, to = NEXT[from], changedAt = o.changedAt
    o.status = to; o.changedAt = now()
    renderQueue({ animate: true })
    // Every move says what happened and can be undone for a few seconds (design §4: mis-taps).
    showToast(ES.queue.moved(o.num, ES.queue.status[to]), {
      ms: 5000, icon: NEXT_ICON[from],
      action: {
        label: `${ic('undo-2')}${ES.queue.undoMove}`,
        valid: () => o.status === to,
        run: () => { o.status = from; o.changedAt = changedAt; advanceLockUntil = 0; renderQueue({ animate: true }) },
      },
    })
  }

  function flashCard(id) {
    const el = $('qlist').querySelector(`[data-id="${id}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' })
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash')
  }

  function openMore(o, anchor) {
    const canCancel = ACTIVE.includes(o.status)
    const pop = openPopover(anchor, `
      <button class="mi" data-act="ticket" type="button">${ic('receipt-text')}${ES.queue.viewTicket}</button>
      ${canCancel ? `<button class="mi danger" data-act="cancel" type="button">${ic('ban')}${ES.queue.cancel}</button>` : ''}`, { alignRight: true })
    pop.querySelector('[data-act="ticket"]').onclick = () => { closeLayer(); openTicket(o) }
    const c = pop.querySelector('[data-act="cancel"]')
    if (c) c.onclick = () => { closeLayer(); openCancel(o) }
  }

  function openCancel(o) {
    const dlg = openDialog(`
      <h2>${ES.cancel.title(o.num)}</h2>
      <p>${ES.cancel.body}</p>
      ${cardHtml(o, { static: true })}
      <span class="reasons-l" id="reasonsL">${ES.queue.cancelReasonLabel}</span>
      <div class="reasons" role="group" aria-labelledby="reasonsL">${ES.cancel.reasons.map((r) => `<button class="sug" type="button">${h(r)}</button>`).join('')}</div>
      <input class="field" id="reasonIn" placeholder="${ES.cancel.otherPlaceholder}" aria-label="${ES.cancel.otherPlaceholder}" autocomplete="off" spellcheck="false">
      <div class="field-err" id="reasonErr"></div>
      <div class="acts">
        <button class="btn ghost" data-act="back" type="button">${ES.cancel.back}</button>
        <button class="btn danger" data-act="ok" type="button">${ic('ban')}${ES.cancel.confirm}</button>
      </div>`)
    let chosen = ''
    const input = dlg.querySelector('#reasonIn')
    dlg.querySelectorAll('.sug').forEach((s) => (s.onclick = () => {
      chosen = chosen === s.textContent ? '' : s.textContent
      dlg.querySelectorAll('.sug').forEach((x) => x.classList.toggle('on', x.textContent === chosen))
      input.value = ''; dlg.querySelector('#reasonErr').textContent = ''
    }))
    input.oninput = () => {
      if (input.value.trim()) { chosen = ''; dlg.querySelectorAll('.sug').forEach((x) => x.classList.remove('on')) }
      dlg.querySelector('#reasonErr').textContent = ''
    }
    dlg.querySelector('[data-act="back"]').onclick = closeLayer
    const ok = () => {
      const reason = input.value.trim() || chosen
      if (!reason) { dlg.querySelector('#reasonErr').textContent = ES.cancel.required; return }
      o.status = 'cancelled'; o.reason = reason; o.changedAt = now()
      closeLayer(); renderQueue({ animate: true })
      showToast(ES.cancel.done(o.num), { ms: 3000, icon: 'ban' })
    }
    dlg.querySelector('[data-act="ok"]').onclick = ok
    input.onkeydown = (e) => { if (e.key === 'Enter') ok() }
    dlg.querySelector('.reasons .sug').focus()
  }

  // ---------------------------------------------------------------- ticket
  function ticketHtml(o, opts = {}) {
    const at = new Date(o.at)
    const bday = businessDate(at, D.settings.businessDayStartHour)
    return `<div class="paper" role="img" aria-label="${ES.ticket.title(o.num)}">
      <div class="center big">${h(D.settings.restaurant.toUpperCase())}</div>
      ${D.settings.ticketHeader.map((l) => `<div class="center">${h(l)}</div>`).join('')}
      ${opts.copy ? `<div class="center copy">*** ${ES.ticket.copy} ***</div>` : ''}
      <div class="rule"></div>
      <div class="row"><b>${ES.ticket.number} ${o.num}</b><span>${formatDayMonth(bday)} ${formatTime(at)}</span></div>
      <div>${ES.ticket.customer} ${h(o.customer)}</div>
      <div class="rule"></div>
      ${o.lines.map((l) => `<div class="row line"><span class="qn">${l.qty}</span><span class="nm">${h(l.name)}</span><span>${formatMoney(l.price * l.qty)}</span></div>
        ${l.note ? `<div class="nt">${h(l.note)}</div>` : ''}`).join('')}
      <div class="rule"></div>
      <div class="row tot"><span>${ES.ticket.total}</span><span>${formatMoney(o.total)}</span></div>
      <div>${ES.ticket.servedBy} ${h(emp(o.by).short)}</div>
      ${o.status === 'cancelled' ? `<div>${h(ES.ticket.voidReason(o.reason))}</div>` : ''}
      <div class="rule"></div>
      <div class="center">${h(D.settings.ticketFooter)}</div>
      ${o.status === 'cancelled' ? `<div class="stamp">${ES.ticket.voided}</div>` : ''}
    </div>`
  }

  // Ticket preview with "Imprimir" (a mock of the receipt printer that comes later, design §5.6:
  // the ticket feeds out of the printer; a second print is marked COPIA) and "Generar PDF".
  function openTicket(o) {
    const at = new Date(o.at)
    const bday = businessDate(at, D.settings.businessDayStartHour)
    const dlg = openDialog(`
      <h2>${ES.ticket.title(o.num)}</h2>
      <div class="ticket-wrap">
        <div class="paper-col" id="paperCol">${ticketHtml(o)}</div>
        <div class="ticket-side">
          <span class="badge st-${o.status} t-status">${ES.queue.status[o.status]}</span>
          <div class="meta">${ic('receipt-text', 'sm')}${ES.ticket.paper(D.settings.paperMm)}</div>
          <div class="p-status" id="pStatus" hidden></div>
          <button class="btn primary" data-act="print" type="button">${ic('printer')}${o.prints ? ES.ticket.printCopy : ES.ticket.print}</button>
          <button class="btn ghost" data-act="pdf" type="button">${ic('file-down')}${ES.ticket.pdf}</button>
          <button class="btn ghost" data-act="close" type="button">${ES.ticket.close}</button>
        </div>
      </div>`, { wide: true })
    dlg.querySelector('[data-act="close"]').onclick = closeLayer
    const printBtn = dlg.querySelector('[data-act="print"]')
    const status = dlg.querySelector('#pStatus')
    printBtn.onclick = () => {
      const copy = (o.prints || 0) > 0
      o.prints = (o.prints || 0) + 1
      printBtn.disabled = true; printBtn.setAttribute('aria-busy', 'true')
      status.hidden = false
      status.className = 'p-status working'
      status.innerHTML = `${ic('loader-circle', 'spin')}<span>${ES.ticket.printing(o.num)}</span>`
      const col = dlg.querySelector('#paperCol')
      col.innerHTML = `
        <div class="printer-scene">
          <div class="printer"><span class="p-name">${ES.ticket.printerName}</span><span class="p-led on"></span><span class="p-slot"></span></div>
          <div class="p-feed">${ticketHtml(o, { copy })}</div>
        </div>`
      const paper = col.querySelector('.paper')
      const done = () => {
        if (!dlg.isConnected) return
        col.querySelector('.p-led').classList.remove('on')
        status.className = 'p-status ok'
        status.innerHTML = `${ic('circle-check')}<span>${ES.ticket.printed(o.num)}</span>`
        printBtn.disabled = false; printBtn.removeAttribute('aria-busy')
        printBtn.innerHTML = `${ic('printer')}${ES.ticket.printCopy}`
      }
      if (reduceMotion() || typeof paper.animate !== 'function') return done()
      // The paper feeds out in small steps, like a thermal printer.
      paper.animate([{ transform: 'translateY(-100%)' }, { transform: 'translateY(0)' }], { duration: 2200, easing: 'steps(22, end)' })
        .onfinish = done
    }
    const pdf = dlg.querySelector('[data-act="pdf"]')
    pdf.onclick = () => {
      pdf.disabled = true; pdf.setAttribute('aria-busy', 'true')
      pdf.innerHTML = `${ic('loader-circle', 'spin')}${ES.ticket.pdfWorking}`
      setTimeout(() => {
        pdf.disabled = false; pdf.removeAttribute('aria-busy')
        pdf.innerHTML = `${ic('file-down')}${ES.ticket.pdf}`
        const [dd, mm] = formatDayMonth(bday).split('/')
        showToast(ES.ticket.pdfDone(ES.ticket.pdfFile(dd, mm, o.num)), { ms: 3500, icon: 'circle-check' })
      }, 900)
    }
    printBtn.focus()
  }

  // ---------------------------------------------------------------- sold out
  function askSoldOut(id) {
    const it = item(id)
    const out = it.soldOut
    const line = !out && ui.draft.lines.find((l) => l.itemId === id)
    const dlg = openDialog(`
      <h2>${out ? ES.menu.restockTitle(h(it.name)) : ES.menu.soldOutTitle(h(it.name))}</h2>
      <p>${out ? ES.menu.restockBody : ES.menu.soldOutBody}${line ? ` <b>${ES.menu.soldOutRemoves(line.qty)}</b>` : ''}</p>
      <div class="acts">
        <button class="btn ghost" data-act="no" type="button">${ES.manage.cancel}</button>
        <button class="btn ${out ? 'primary' : 'danger'}" data-act="yes" type="button">${ic(out ? 'check' : 'circle-slash-2')}${out ? ES.menu.restockConfirm : ES.menu.soldOutConfirm}</button>
      </div>`)
    dlg.querySelector('[data-act="no"]').onclick = closeLayer
    const yes = dlg.querySelector('[data-act="yes"]')
    yes.onclick = () => {
      const removed = setSoldOut(id, !out)
      closeLayer()
      const msg = out ? ES.menu.restockToast(it.name) : removed ? ES.menu.soldOutToastRemoved(it.name) : ES.menu.soldOutToast(it.name)
      showToast(msg, { ms: 3000, icon: out ? 'circle-check' : 'circle-slash-2' })
    }
    yes.focus()
  }
  /** Marks an item sold out or back; a sold-out item leaves the draft. Returns how many were removed. */
  function setSoldOut(id, v) {
    item(id).soldOut = v
    const line = v && ui.draft.lines.find((l) => l.itemId === id)
    if (line) ui.draft.lines = ui.draft.lines.filter((l) => l !== line)
    renderGrid(); renderBar()
    return line ? line.qty : 0
  }

  // ---------------------------------------------------------------- user switch
  function openUsers(anchor) {
    const pop = openPopover(anchor, `
      <h3>${ES.header.whoIsWorking}</h3>
      ${D.employees.map((e) => `<button class="mi ${e.id === D.currentUser ? 'on' : ''}" data-id="${e.id}" type="button">
        <span class="avatar ${e.role === 'manager' ? 'mgr' : ''}">${initials(e.name)}</span>
        <span>${h(e.name)}<span class="sub">${ES.roles[e.role]}</span></span>
        ${e.id === D.currentUser ? ic('check', 'check') : ''}
      </button>`).join('')}`, { alignRight: true })
    pop.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => {
      D.currentUser = b.dataset.id; closeLayer()
      if (ui.view === 'manage' && me().role !== 'manager') leaveManage()
      else renderHeader()
    }))
  }

  // ---------------------------------------------------------------- manage
  // Wrong PIN: the card shakes and stays red this long, then fades back.
  // Right PIN: the success view shows this long before Administrar opens (motion never makes the user wait).
  const PIN_BAD_MS = 1200
  const PIN_OK_MS = 700
  // Lucide's circle-check, inline so the circle and the tick can draw themselves.
  const OK_CHECK = '<svg class="ok-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" transform="rotate(-90 12 12)"/><path d="m9 12 2 2 4-4"/></svg>'
  function openPin() {
    let pin = ''
    let done = false
    let badTimer = 0
    const dlg = openDialog(`
      <div class="pin">
        <div class="pin-pad">
          <div class="lock">${ic('lock', 'lg')}</div>
          <h2>${ES.manage.pinTitle}</h2>
          <p>${ES.manage.pinBody}</p>
          <div class="dots" id="dots">${'<span></span>'.repeat(4)}</div>
          <div class="msg" id="pinMsg" role="status" aria-live="polite"></div>
          <div class="keys">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="key" data-k="${n}" type="button">${n}</button>`).join('')}
            <button class="key blank" type="button" tabindex="-1" aria-hidden="true"></button>
            <button class="key" data-k="0" type="button">0</button>
            <button class="key" data-k="del" type="button" aria-label="${ES.manage.pinDelete}">${ic('delete', 'lg')}</button>
          </div>
          <button class="btn ghost" data-act="cancel" type="button">${ES.manage.cancel}</button>
        </div>
        <div class="pin-ok-view" id="pinOk" role="status" hidden>
          <div class="ok-badge">${OK_CHECK}</div>
          <h2>${ES.manage.pinOkTitle}</h2>
          <p>${ES.manage.pinOkBody}</p>
        </div>
      </div>`, { narrow: true, onKey: (e) => {
        if (/^\d$/.test(e.key)) press(e.key)
        else if (e.key === 'Backspace') press('del')
      } })
    const dots = dlg.querySelector('#dots')
    const msg = dlg.querySelector('#pinMsg')
    const motion = () => !reduceMotion() && typeof dlg.animate === 'function'
    const paint = () => dots.querySelectorAll('span').forEach((s, i) => s.classList.toggle('on', i < pin.length))
    function clearBad() { clearTimeout(badTimer); dlg.classList.remove('pin-bad') }
    function wrong() {
      pin = ''; paint()
      msg.textContent = ES.manage.pinWrong
      clearBad()
      dlg.classList.add('pin-bad')
      badTimer = setTimeout(() => dlg.classList.remove('pin-bad'), PIN_BAD_MS) // the red then fades out (CSS)
      // The shake runs here, not as a CSS animation on the card, so it never restarts the card's opening animation.
      if (motion()) {
        dlg.animate([{ transform: 'none' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' },
          { transform: 'translateX(-6px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' })
      }
    }
    function right() {
      done = true
      clearBad()
      dlg.querySelectorAll('.pin-pad button').forEach((b) => (b.disabled = true))
      dlg.classList.add('pin-ok') // the card turns green; the pad swipes out to the left (CSS)
      const view = dlg.querySelector('#pinOk')
      view.hidden = false
      // Cancel was swiped away, but a click outside still closes the card; then nothing opens.
      const go = () => { if (dlg.isConnected) { closeLayer(); ui.view = 'manage'; renderHeader(); renderManage() } }
      if (typeof view.animate !== 'function' || reduceMotion()) return go() // no motion: open at once
      // The success view slides in from the right and holds; Administrar opens when it ends.
      view.animate([{ opacity: 0, transform: 'translateX(3rem)' }, { opacity: 1, transform: 'none', offset: 0.16 }, { opacity: 1, transform: 'none' }],
        { duration: PIN_OK_MS, easing: 'cubic-bezier(.2,.8,.2,1)' }).finished.then(go, () => {})
    }
    function press(k) {
      if (done) return
      if (k === 'del') pin = pin.slice(0, -1)
      else if (pin.length < 4) pin += k
      msg.textContent = ''
      clearBad()
      paint()
      if (pin.length === 4) {
        const ok = D.employees.some((e) => e.role === 'manager' && e.pin === pin)
        done = true // ignore keys during the short beat before the result shows
        setTimeout(() => { done = false; if (ok) right(); else wrong() }, 160)
      }
    }
    dlg.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => press(b.dataset.k)))
    dlg.querySelector('[data-act="cancel"]').onclick = () => closeLayer()
  }

  const NAV = [
    ['items', 'utensils-crossed'], ['categories', 'tags'], ['employees', 'users'],
    ['talonarios', 'receipt-text'], ['backups', 'hard-drive-download'], ['settings', 'sliders-horizontal'],
  ]

  // The side menu and page fade in only when the tab changes. Clicks inside a page
  // (filters, ★, switches) update its content in place, keeping the scroll position.
  function renderManage() {
    const v = $('manageView')
    if (v.dataset.tab === ui.manageTab && $('mMain')) return renderManagePage()
    v.dataset.tab = ui.manageTab
    v.innerHTML = `
      <nav class="m-nav">
        ${NAV.map(([k, icon]) => `<button class="mi ${ui.manageTab === k ? 'on' : ''}" data-tab="${k}" type="button">${ic(icon)}${ES.manage.nav[k]}</button>`).join('')}
      </nav>
      <section class="m-main" id="mMain"></section>`
    v.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { ui.manageTab = b.dataset.tab; renderManage() }))
    renderManagePage()
  }

  function renderManagePage() {
    const main = $('mMain'), top = main.scrollTop
    if (ui.manageTab === 'items') renderItems(main)
    else if (ui.manageTab === 'categories') renderCategories(main)
    else if (ui.manageTab === 'talonarios') renderTalonarios(main)
    else if (ui.manageTab === 'settings') renderSettings(main)
    else main.innerHTML = `<div class="m-head"><div><h2>${ES.manage.nav[ui.manageTab]}</h2></div></div>
      <div class="placeholder"><span class="placeholder-ic">${ic(NAV.find((n) => n[0] === ui.manageTab)[1])}</span><div>${ES.manage.soon}</div></div>`
    if (!main.querySelector('.row-flash')) main.scrollTop = top
  }

  const sortedItems = () => Object.values(D.items).sort((a, b) => cat(a.cat).order - cat(b.cat).order || a.order - b.order)

  function renderItems(main) {
    const all = sortedItems()
    const list = ui.manageCat === 'all' ? all : all.filter((i) => i.cat === ui.manageCat)
    main.innerHTML = `
      <div class="m-head">
        <div><h2>${ES.manage.itemsTitle}</h2><div class="sub">${ES.manage.itemsCount(all.length)}</div></div>
        <button class="btn primary" data-act="new" type="button">${ic('plus')}${ES.manage.addItem}</button>
      </div>
      <div class="m-filters pills">
        <button class="pill ${ui.manageCat === 'all' ? 'on' : ''}" data-cat="all" type="button"><span>${ES.manage.all}</span><span class="n">${all.length}</span></button>
        ${D.categories.map((c) => `<button class="pill ${ui.manageCat === c.id ? 'on' : ''}" data-cat="${c.id}" type="button" style="--c:${c.color}"><span class="dot"></span><span>${h(c.name)}</span><span class="n">${all.filter((i) => i.cat === c.id).length}</span></button>`).join('')}
      </div>
      <table class="table items">
        <thead><tr><th>${ES.manage.colName}</th><th>${ES.manage.colCategory}</th><th class="r">${ES.manage.colPrice}</th><th>${ES.manage.colPopular}</th><th>${ES.manage.colToday}</th><th></th></tr></thead>
        <tbody>${list.map((i) => `<tr data-id="${i.id}" class="${i.active ? '' : 'off'} ${i.id === ui.flashId ? 'row-flash' : ''}">
          <td><span class="nm"><span class="dot" style="--c:${cat(i.cat).color}"></span><span class="nm-text"><span>${h(i.name)}${i.active ? '' : ` <span class="tag">${ES.manage.hidden}</span>`}</span>${i.description ? `<span class="desc">${h(i.description)}</span>` : ''}</span></span></td>
          <td>${h(cat(i.cat).name)}</td>
          <td class="r">${formatMoney(i.price)}</td>
          <td><button class="star-btn ${i.popular ? 'on' : ''}" data-star type="button" aria-label="${ES.manage.colPopular}">${ic('star')}</button></td>
          <td><button class="switch ${i.soldOut ? '' : 'on'}" data-out type="button"><span class="tr"></span><span class="lb">${i.soldOut ? ES.menu.soldOut : ES.manage.available}</span></button></td>
          <td class="r"><button class="btn ghost sm" data-edit type="button">${ic('pencil', 'sm')}${ES.manage.edit}</button></td>
        </tr>`).join('')}</tbody>
      </table>`
    ui.flashId = null
    main.querySelector('[data-act="new"]').onclick = () => openItemForm(null)
    main.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { ui.manageCat = b.dataset.cat; renderManage() }))
    main.querySelectorAll('tr[data-id]').forEach((tr) => {
      const id = tr.dataset.id
      tr.querySelector('[data-star]').onclick = () => { setPopular(id, !item(id).popular); renderManage() }
      tr.querySelector('[data-out]').onclick = () => {
        const removed = setSoldOut(id, !item(id).soldOut); renderManage()
        if (removed) showToast(ES.menu.soldOutToastRemoved(item(id).name), { ms: 3500, icon: 'circle-slash-2' })
      }
      tr.querySelector('[data-edit]').onclick = () => openItemForm(id)
    })
    const flashed = main.querySelector('.row-flash')
    if (flashed) flashed.scrollIntoView({ block: 'nearest' })
  }

  function setPopular(id, v) {
    item(id).popular = v
    D.popular = D.popular.filter((x) => x !== id)
    if (v) D.popular.push(id)
  }

  /** "12", "12,5", "12,50", "12.50", "1.234,50" → centavos, or NaN. */
  function parsePrice(text) {
    let t = String(text).trim().replace(/^bs\s*/i, '').replace(/\s/g, '')
    if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN
    return Math.round(parseFloat(t) * 100)
  }
  const priceText = (c) => formatMoney(c).replace(/^\S+\s/, '')

  function switchHtml(name, on, label) {
    return `<button class="switch ${on ? 'on' : ''}" data-switch="${name}" type="button" role="switch" aria-checked="${on}"><span class="tr"></span><span class="lb">${label}</span></button>`
  }

  function openItemForm(id) {
    const it = id ? item(id) : null
    const st = {
      cat: it ? it.cat : (ui.manageCat !== 'all' ? ui.manageCat : D.categories[0].id),
      popular: it ? it.popular : false,
      available: it ? !it.soldOut : true,
      visible: it ? it.active : true,
    }
    const dlg = openDialog(`
      <h2>${it ? ES.manage.itemEdit : ES.manage.itemNew}</h2>
      <div class="form">
        <div class="fl"><label class="fl-l" for="fName">${ES.manage.fieldName}</label>
          <input class="field" id="fName" autocomplete="off" spellcheck="false" placeholder="${ES.manage.namePlaceholder}">
          <div class="field-err" id="fNameErr"></div></div>
        <div class="fl"><span class="fl-l" id="fCatL">${ES.manage.fieldCategory}</span>
          <div class="choice" id="fCat" role="group" aria-labelledby="fCatL">${D.categories.map((c) => `<button class="sug cat-opt" data-cat="${c.id}" type="button" style="--c:${c.color}"><span class="dot"></span>${h(c.name)}</button>`).join('')}</div></div>
        <div class="fl"><label class="fl-l" for="fPrice">${ES.manage.fieldPrice}</label>
          <span class="money-in"><span class="cur">${ES.money.symbol}</span><input class="field" id="fPrice" inputmode="decimal" autocomplete="off" placeholder="0,00"></span>
          <div class="field-err" id="fPriceErr"></div></div>
        <div class="fl"><label class="fl-l" for="fDesc">${ES.manage.fieldDescription} <span class="opt">${ES.manage.optional}</span></label>
          <textarea class="field area" id="fDesc" rows="2" placeholder="${ES.manage.descPlaceholder}"></textarea></div>
        <div class="fl"><label class="fl-l" for="fShort">${ES.manage.fieldShort} <span class="opt">${ES.manage.shortHint}</span></label>
          <input class="field" id="fShort" autocomplete="off" spellcheck="false"></div>
        <div class="toggles">${switchHtml('popular', st.popular, ES.manage.popularToggle)}${switchHtml('available', st.available, ES.manage.availableToggle)}${it ? switchHtml('visible', st.visible, ES.manage.visibleToggle) : ''}</div>
      </div>
      <div class="acts">
        <button class="btn ghost" data-act="cancel" type="button">${ES.manage.cancel}</button>
        <button class="btn primary" data-act="save" type="button">${ic('check')}${it ? ES.manage.save : ES.manage.addToMenu}</button>
      </div>`, { form: true })
    const $f = (sel) => dlg.querySelector(sel)
    if (it) { $f('#fName').value = it.name; $f('#fPrice').value = priceText(it.price); $f('#fDesc').value = it.description; $f('#fShort').value = it.shortName }
    const paintCat = () => dlg.querySelectorAll('.cat-opt').forEach((b) => b.classList.toggle('on', b.dataset.cat === st.cat))
    paintCat()
    dlg.querySelectorAll('.cat-opt').forEach((b) => (b.onclick = () => { st.cat = b.dataset.cat; paintCat() }))
    dlg.querySelectorAll('[data-switch]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.switch; st[k] = !st[k]
      b.classList.toggle('on', st[k]); b.setAttribute('aria-checked', st[k])
    }))
    dlg.querySelectorAll('.field').forEach((f) => f.addEventListener('input', () => {
      f.classList.remove('bad'); const err = $f(`#${f.id}Err`); if (err) err.textContent = ''
    }))
    $f('#fPrice').addEventListener('blur', () => { const c = parsePrice($f('#fPrice').value); if (c > 0) $f('#fPrice').value = priceText(c) })
    $f('[data-act="cancel"]').onclick = closeLayer
    const save = () => {
      const name = $f('#fName').value.trim()
      const price = parsePrice($f('#fPrice').value)
      const nameOk = !!name, priceOk = price > 0
      $f('#fName').classList.toggle('bad', !nameOk); $f('#fNameErr').textContent = nameOk ? '' : ES.manage.errName
      $f('#fPrice').classList.toggle('bad', !priceOk); $f('#fPriceErr').textContent = priceOk ? '' : ES.manage.errPrice
      if (!nameOk || !priceOk) { $f(nameOk ? '#fPrice' : '#fName').focus(); return }
      let target = it
      if (!target) {
        const nid = `item-${Object.keys(D.items).length + 1}`
        const order = Math.max(-1, ...Object.values(D.items).filter((x) => x.cat === st.cat).map((x) => x.order)) + 1
        target = D.items[nid] = { id: nid, cat: st.cat, order, active: true, soldOut: false, popular: false }
      } else if (target.cat !== st.cat) {
        target.order = Math.max(-1, ...Object.values(D.items).filter((x) => x.cat === st.cat).map((x) => x.order)) + 1
      }
      const shown = st.visible && !target.active, hidden = !st.visible && target.active
      Object.assign(target, { name, price, cat: st.cat, description: $f('#fDesc').value.trim(), shortName: $f('#fShort').value.trim(), active: st.visible })
      setPopular(target.id, st.popular)
      setSoldOut(target.id, !st.available)
      closeLayer()
      if (!it) ui.manageCat = 'all'
      ui.flashId = target.id; renderManage()
      const msg = !it ? ES.manage.itemAdded(name) : hidden ? ES.manage.itemHidden(name) : shown ? ES.manage.itemShown(name) : ES.manage.itemSaved(name)
      showToast(msg, { ms: 3000, icon: hidden ? 'eye-off' : shown ? 'eye' : 'circle-check' })
    }
    $f('[data-act="save"]').onclick = save
    dlg.querySelectorAll('input.field').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') save() }))
    setTimeout(() => $f('#fName').focus(), 0)
  }

  function renderCategories(main) {
    const items = Object.values(D.items)
    main.innerHTML = `
      <div class="m-head">
        <div><h2>${ES.manage.catTitle}</h2><div class="sub">${ES.manage.catCount(D.categories.length)}</div></div>
        <button class="btn primary" data-act="new" type="button">${ic('plus')}${ES.manage.catNew}</button>
      </div>
      <table class="table">
        <thead><tr><th>${ES.manage.colName}</th><th>${ES.manage.colItems}</th><th>${ES.manage.colOnScreen}</th><th></th></tr></thead>
        <tbody>${D.categories.map((c) => `<tr data-id="${c.id}" class="${c.id === ui.flashId ? 'row-flash' : ''}">
          <td><span class="nm"><span class="dot lg" style="--c:${c.color}"></span>${h(c.name)}</span></td>
          <td class="num">${ES.manage.itemsCount(items.filter((i) => i.cat === c.id).length)}</td>
          <td><span class="pill demo-pill" style="--c:${c.color}"><span class="dot"></span><span>${h(c.name)}</span></span></td>
          <td class="r"><button class="btn ghost sm" data-edit type="button">${ic('pencil', 'sm')}${ES.manage.edit}</button></td>
        </tr>`).join('')}</tbody>
      </table>`
    ui.flashId = null
    main.querySelector('[data-act="new"]').onclick = () => openCategoryForm(null)
    main.querySelectorAll('tr[data-id]').forEach((tr) => (tr.querySelector('[data-edit]').onclick = () => openCategoryForm(tr.dataset.id)))
  }

  function openCategoryForm(id) {
    const c = id ? cat(id) : null
    const colors = window.DEMO_DATA.CATEGORY_COLORS
    const used = D.categories.map((x) => x.color)
    let color = c ? c.color : (colors.find((x) => !used.includes(x)) || colors[0])
    const dlg = openDialog(`
      <h2>${c ? ES.manage.catEdit : ES.manage.catNew}</h2>
      <div class="form">
        <div class="fl"><label class="fl-l" for="cName">${ES.manage.fieldName}</label>
          <input class="field" id="cName" autocomplete="off" spellcheck="false" placeholder="${ES.manage.catPlaceholder}">
          <div class="field-err" id="cNameErr"></div></div>
        <div class="fl"><span class="fl-l">${ES.manage.fieldColor}</span>
          <div class="swatches">${colors.map((x) => `<button class="swatch" data-color="${x}" type="button" style="--c:${x}" aria-label="${x}">${ic('check', 'sm')}</button>`).join('')}</div></div>
        <div class="fl"><span class="fl-l">${ES.manage.preview}</span>
          <div class="preview-row"><span class="pill demo-pill" id="cPrev"><span class="dot"></span><span id="cPrevName"></span></span></div></div>
      </div>
      <div class="acts">
        <button class="btn ghost" data-act="cancel" type="button">${ES.manage.cancel}</button>
        <button class="btn primary" data-act="save" type="button">${ic('check')}${c ? ES.manage.save : ES.manage.catCreate}</button>
      </div>`, { form: true })
    const $f = (sel) => dlg.querySelector(sel)
    const nameIn = $f('#cName')
    if (c) nameIn.value = c.name
    const paint = () => {
      dlg.querySelectorAll('.swatch').forEach((b) => b.classList.toggle('on', b.dataset.color === color))
      $f('#cPrev').style.setProperty('--c', color)
      $f('#cPrevName').textContent = nameIn.value.trim() || ES.manage.catPlaceholder
    }
    paint()
    nameIn.oninput = () => { paint(); $f('#cNameErr').textContent = ''; nameIn.classList.remove('bad') }
    dlg.querySelectorAll('.swatch').forEach((b) => (b.onclick = () => { color = b.dataset.color; paint() }))
    $f('[data-act="cancel"]').onclick = closeLayer
    const save = () => {
      const name = nameIn.value.trim()
      const taken = D.categories.some((x) => x !== c && norm(x.name) === norm(name))
      if (!name || taken) { nameIn.classList.add('bad'); $f('#cNameErr').textContent = name ? ES.manage.errCatTaken : ES.manage.errCatName; nameIn.focus(); return }
      let target = c
      if (!target) {
        target = { id: `category-${D.categories.length + 1}`, order: D.categories.length, active: true }
        D.categories.push(target)
      }
      Object.assign(target, { name, color })
      closeLayer(); ui.flashId = target.id; renderManage()
      showToast(c ? ES.manage.catSaved(name) : ES.manage.catAdded(name), { ms: 3000, icon: 'circle-check' })
    }
    $f('[data-act="save"]').onclick = save
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') save() })
    setTimeout(() => nameIn.focus(), 0)
  }

  function renderSettings(main) {
    const cur = D.settings.queueOrder
    main.innerHTML = `
      <div class="m-head"><div><h2>${ES.manage.settingsTitle}</h2><div class="sub">${ES.manage.settingsSub}</div></div></div>
      <section class="set-group">
        <h3>${ES.manage.queueOrderTitle}</h3>
        <p class="set-hint">${ES.manage.queueOrderHint}</p>
        <div class="opt-cards" role="radiogroup" aria-label="${ES.manage.queueOrderTitle}">
          ${Object.entries(ES.manage.queueOrders).map(([k, v]) => `
            <button class="opt-card ${k === cur ? 'on' : ''}" data-order="${k}" role="radio" aria-checked="${k === cur}" type="button">
              <span class="radio"></span>
              <span class="opt-text"><b>${v.name}</b><span>${v.desc}</span>
                <span class="opt-seq">${v.order.map((s) => `<span>${s}</span>`).join(ic('chevron-right', 'sm'))}</span></span>
            </button>`).join('')}
        </div>
      </section>
      <p class="set-more">${ic('info', 'sm')}${ES.manage.moreSettings}</p>`
    main.querySelectorAll('[data-order]').forEach((b) => (b.onclick = () => {
      if (D.settings.queueOrder === b.dataset.order) return
      D.settings.queueOrder = b.dataset.order
      renderSettings(main)
      showToast(ES.manage.queueOrderSaved(ES.manage.queueOrders[b.dataset.order].name), { ms: 2500 })
    }))
  }

  function renderTalonarios(main) {
    const bday = businessDate(new Date(), D.settings.businessDayStartHour)
    const list = D.orders.slice().sort((a, b) => a.num - b.num)
    const voided = list.filter((o) => o.status === 'cancelled').length
    main.innerHTML = `
      <div class="m-head">
        <div><h2>${ES.manage.talonariosTitle}</h2><div class="sub">${ES.manage.talonariosDay(formatShortDate(bday))} · ${ES.manage.talonariosSummary(list.length - voided, voided)}</div></div>
        <span class="ok-line">${ic('circle-check')}${ES.manage.noGaps}</span>
      </div>
      <table class="table">
        <thead><tr><th>${ES.manage.colNumber}</th><th>${ES.manage.colTime}</th><th>${ES.manage.colCustomer}</th><th>${ES.manage.colStatus}</th><th class="r">${ES.manage.colTotal}</th><th></th></tr></thead>
        <tbody>${list.map((o) => `<tr data-id="${o.id}">
          <td class="num"><b>${o.num}</b></td>
          <td class="num">${formatDayMonth(bday)} ${formatTime(new Date(o.at))}</td>
          <td>${h(o.customer)}</td>
          <td><span class="badge ${o.status === 'cancelled' ? 'st-cancelled' : 'st-ready'}">${o.status === 'cancelled' ? ES.manage.voided : ES.manage.issued}</span></td>
          <td class="r">${formatMoney(o.total)}</td>
          <td class="r"><button class="btn ghost" data-ticket type="button" style="height:2.25rem">${ic('receipt-text', 'sm')}${ES.queue.viewTicket}</button></td>
        </tr>`).join('')}</tbody>
      </table>`
    main.querySelectorAll('[data-ticket]').forEach((b) => (b.onclick = () => openTicket(D.orders.find((o) => o.id === b.closest('tr').dataset.id))))
  }

  function leaveManage() { delete $('manageView').dataset.tab; ui.view = 'order'; renderHeader(); renderPills(); renderGrid(); renderBar(); renderQueue({ animate: true }) }

  // ---------------------------------------------------------------- layer: dialogs, popovers, toast
  let layerKey = null
  let layerReturn = null // the control to refocus when the layer closes
  const layerOpen = () => !!$('layer').firstElementChild
  const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), textarea:not([disabled])'
  const focusables = (box) => [...box.querySelectorAll(FOCUSABLE)]
    .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
  // Tab and Shift+Tab cycle inside the open dialog or popover; the screen behind it is out of reach.
  function trapTab(e) {
    const box = $('layer').querySelector('.dialog, .pop')
    if (!box) return
    e.preventDefault()
    const items = focusables(box)
    if (!items.length) return box.focus()
    const i = items.indexOf(document.activeElement)
    const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i < 0 || i === items.length - 1 ? 0 : i + 1)
    items[next].focus()
  }

  // Dialogs zoom out of the control that opened them and shrink back into it when they
  // close, like a macOS window opening from the Dock. The last press is remembered here,
  // because the control (a popover item, say) is often gone by the time the dialog opens.
  let lastPress = null
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest && e.target.closest('button, .tile, a, [role="button"]')
    if (el) lastPress = { rect: el.getBoundingClientRect(), t: performance.now() }
  }, true)
  const canZoom = (el) => !reduceMotion() && typeof el.animate === 'function'
  // Keyframes from the origin rectangle (or a small centred card when there is none) to the dialog's place.
  function zoomFrames(dlg, from) {
    const r = dlg.getBoundingClientRect()
    let start = 'scale(.86)'
    if (from && from.width && r.width) {
      const dx = from.left + from.width / 2 - (r.left + r.width / 2)
      const dy = from.top + from.height / 2 - (r.top + r.height / 2)
      start = `translate(${dx}px, ${dy}px) scale(${Math.max(from.width / r.width, 0.05)}, ${Math.max(from.height / r.height, 0.05)})`
    }
    return [{ transform: start, opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }]
  }

  function closeLayer(opts = {}) {
    const layer = $('layer'), scrim = layer.firstElementChild
    const dlg = scrim && scrim.classList.contains('scrim') ? scrim.firstElementChild : null
    const ret = layerReturn
    layerKey = null; layerReturn = null
    const refocus = () => { if (!opts.keepFocus && ret && ret.isConnected) ret.focus({ preventScroll: true }) }
    if (!dlg || opts.instant || !canZoom(dlg)) { layer.innerHTML = ''; refocus(); return }
    // The app sees the layer closed at once: the dialog moves out of #layer, loses its ids
    // and clicks, and stays on screen only for the closing zoom.
    scrim.remove(); layer.innerHTML = ''
    scrim.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
    scrim.inert = true; scrim.classList.add('leaving')
    document.body.appendChild(scrim)
    refocus()
    scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' })
    dlg.animate(zoomFrames(dlg, dlg.zoomFrom).reverse(), { duration: 240, easing: 'cubic-bezier(.5,0,.75,.2)', fill: 'forwards' })
      .finished.then(() => scrim.remove(), () => scrim.remove())
  }

  function openDialog(inner, opts = {}) {
    // A dialog opened from a popover item returns focus to the popover's own button.
    const active = document.activeElement
    const ret = layerOpen() ? layerReturn : active && active !== document.body ? active : null
    closeLayer({ instant: true, keepFocus: true })
    layerReturn = ret
    $('layer').innerHTML = `<div class="scrim"><div class="dialog ${opts.wide ? 'wide' : ''} ${opts.narrow ? 'narrow' : ''} ${opts.form ? 'formdlg' : ''}" role="dialog" aria-modal="true">${inner}</div></div>`
    const scrim = $('layer').firstElementChild
    scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) closeLayer() })
    layerKey = opts.onKey || null
    const dlg = scrim.firstElementChild
    if (canZoom(dlg)) {
      dlg.zoomFrom = lastPress && performance.now() - lastPress.t < 1500 ? lastPress.rect : null
      dlg.animate(zoomFrames(dlg, dlg.zoomFrom), { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' })
    }
    // Focus moves into the dialog; callers then put it on the control that suits it.
    dlg.tabIndex = -1
    dlg.focus({ preventScroll: true })
    return dlg
  }

  function openPopover(anchor, inner, opts = {}) {
    closeLayer({ keepFocus: true })
    layerReturn = anchor
    $('layer').innerHTML = `<div class="pop-catch"></div><div class="pop">${inner}</div>`
    const [scrim, pop] = $('layer').children
    scrim.addEventListener('mousedown', closeLayer)
    const r = anchor.getBoundingClientRect()
    const pr = pop.getBoundingClientRect()
    let left = opts.alignRight ? r.right - pr.width : r.left
    left = Math.max(8, Math.min(left, innerWidth - pr.width - 8))
    let top = opts.above ? r.top - pr.height - 8 : r.bottom + 8
    if (!opts.above && top + pr.height > innerHeight - 8) top = r.top - pr.height - 8
    pop.style.left = left + 'px'; pop.style.top = Math.max(8, top) + 'px'
    pop.tabIndex = -1
    const first = focusables(pop)[0]
    ;(first || pop).focus({ preventScroll: true })
    return pop
  }

  // The order toast holds at most one Undo. A plain notice never replaces a live Undo: it shows
  // in its own small toast above it, like the print notice.
  let toastTimer, countdownTimer, infoTimer
  let toastUndo = null // { valid } while the order toast offers an Undo that still applies
  function showToast(msg, opts = {}) {
    if (!opts.action && toastUndo && $('toast').classList.contains('show')) return showInfo(msg, opts)
    const t = $('toast'), bar = $('toastBar'), btn = $('toastAction')
    $('toastMsg').textContent = msg
    t.querySelector('.toast-ic use').setAttribute('href', `#i-${opts.icon || 'circle-check'}`)
    btn.innerHTML = opts.action ? opts.action.label : ''
    btn.onclick = opts.action ? () => { hideToast(); opts.action.run() } : null
    toastUndo = opts.action ? { valid: opts.action.valid || (() => true) } : null
    clearInterval(countdownTimer)
    bar.style.display = opts.bar ? '' : 'none'
    bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)'; void bar.offsetWidth
    if (opts.bar && reduceMotion()) {
      // Without motion the bar can't count down, so the button shows the seconds left.
      bar.style.display = 'none'
      let left = Math.round(opts.ms / 1000)
      btn.insertAdjacentHTML('beforeend', `<span class="cd">(${left})</span>`)
      countdownTimer = setInterval(() => { const cd = btn.querySelector('.cd'); if (cd && left > 1) cd.textContent = `(${--left})` }, 1000)
    } else if (opts.bar) { bar.style.transition = `transform ${opts.ms}ms linear`; bar.style.transform = 'scaleX(0)' }
    t.classList.add('show')
    stackToasts()
    clearTimeout(toastTimer)
    toastTimer = setTimeout(hideToast, opts.ms || 3000)
  }
  function hideToast() {
    clearTimeout(toastTimer); clearInterval(countdownTimer); toastUndo = null
    $('toast').classList.remove('show'); stackToasts()
  }
  // An Undo whose order has moved on would do nothing: its button goes, the message stays.
  function refreshToastAction() {
    if (!toastUndo || toastUndo.valid()) return
    toastUndo = null; clearInterval(countdownTimer)
    $('toastAction').innerHTML = ''; $('toastBar').style.display = 'none'
  }
  function showInfo(msg, opts = {}) {
    const t = $('infoToast')
    $('infoMsg').textContent = msg
    t.querySelector('use').setAttribute('href', `#i-${opts.icon || 'circle-check'}`)
    t.classList.add('show'); stackToasts()
    clearTimeout(infoTimer)
    infoTimer = setTimeout(hideInfo, opts.ms || 3000)
  }
  function hideInfo() { clearTimeout(infoTimer); $('infoToast').classList.remove('show'); stackToasts() }
  // Toasts stack upwards: the order toast, then the print notice, then other notices. On the order
  // screen they sit just above the order bar, centred on the order column, so they never cover
  // Registrar or the queue.
  function stackToasts() {
    const barBox = $('orderbar').getBoundingClientRect()
    const onOrder = ui.view === 'order' && barBox.width
    let bottom = onOrder ? document.documentElement.clientHeight - barBox.top + 12
      : parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.5
    for (const id of ['toast', 'printToast', 'infoToast']) {
      const t = $(id)
      t.style.left = onOrder ? `${barBox.left + barBox.width / 2}px` : ''
      t.style.bottom = `${bottom}px`
      if (t.classList.contains('show')) bottom += t.getBoundingClientRect().height + 8
    }
  }

  // ---------------------------------------------------------------- style toggle (Alt+Shift+T)
  // Switches between the two candidate styles without reloading, and writes the choice
  // into the address (#style=…) so F5 keeps it.
  const THEME_FILES = { crisp: 'css/themes/crisp.css', warm: 'css/themes/warm.css' }
  function toggleTheme() {
    const root = document.documentElement
    const next = root.dataset.theme === 'warm' ? 'crisp' : 'warm'
    const link = $('theme')
    root.classList.add('preload') // no transitions while the colours swap
    link.onload = () => {
      renderGrid()
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('preload')))
    }
    link.href = THEME_FILES[next]
    root.dataset.theme = next
    try {
      const url = new URL(location.href)
      url.searchParams.delete('style')
      const hash = new URLSearchParams(url.hash.slice(1)); hash.set('style', next)
      url.hash = hash.toString()
      history.replaceState(null, '', url)
    } catch (err) { /* the address just keeps the old style */ }
    showToast(ES.demo.theme(ES.demo.themeNames[next]), { ms: 1500, icon: 'circle-check' })
  }

  // ---------------------------------------------------------------- wiring
  function renderAll() {
    renderHeader(); renderPills(); renderGrid(); renderBar(); renderQueue()
    if (ui.view === 'manage') renderManage()
  }

  $('reg').onclick = tryRegister
  $('cust').addEventListener('keydown', (e) => { if (e.key === 'Enter') tryRegister() })
  $('cust').addEventListener('input', () => {
    const c = $('cust'); c.classList.remove('missing'); c.placeholder = ES.bar.customerPlaceholder; ui.draft.customer = c.value
  })
  $('qsearch').addEventListener('input', () => { ui.qsearch = $('qsearch').value; renderQueue() })
  $('qsearch').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('qsearch').value = ''; ui.qsearch = ''; renderQueue(); $('qsearch').blur() } })
  $('manageBtn').onclick = () => (ui.view === 'order' ? openPin() : leaveManage())
  $('userBtn').onclick = (e) => openUsers(e.currentTarget)

  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && e.code === 'KeyR') { e.preventDefault(); reset(); return }
    if (e.altKey && e.shiftKey && e.code === 'KeyT') { e.preventDefault(); toggleTheme(); return }
    if (layerOpen()) {
      if (e.key === 'Escape') { closeLayer(); return }
      if (e.key === 'Tab') { trapTab(e); return }
      if (layerKey && e.target.tagName !== 'INPUT') { layerKey(e) }
      return
    }
    const t = e.target
    if (t.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey || ui.view !== 'order') return
    if (e.key === 'Escape' && ui.query) { clearQuery(); return }
    if (e.key.length === 1 && /\S/.test(e.key)) {
      e.preventDefault()
      const q = $('q'); q.focus(); q.value += e.key; ui.query = q.value
      syncPillState(); renderGrid('soft')
    }
  })

  // A desktop app, not a web page: right-click opens no browser menu outside text fields (those keep
  // Cut/Copy/Paste), and the webview's find, print, save, view-source and zoom keys do nothing.
  // Reload (F5, Ctrl+R) would drop the order in progress, so the app (Tauri) blocks it too; the demo
  // lets it through so the presenter can reload the page.
  const IN_APP = '__TAURI_INTERNALS__' in window
  const BLOCKED_CTRL = ['f', 'g', 'p', 's', 'u', 'o', 'j', 'h', '+', '-', '=', '0']
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea')) e.preventDefault() })
  document.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey
    if ((ctrl && !e.altKey && BLOCKED_CTRL.includes(k)) || k === 'f3' || k === 'f7' ||
      (IN_APP && (k === 'f5' || (ctrl && k === 'r')))) e.preventDefault()
  }, true)
  document.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault() }, { passive: false })

  let resizeRaf
  new ResizeObserver(() => { cancelAnimationFrame(resizeRaf); resizeRaf = requestAnimationFrame(() => renderGrid()) }).observe($('gridwrap'))
  setInterval(() => { if (ui.view === 'order') renderQueue(); renderHeader() }, 30000)

  if (params.has('debug')) {
    let errors = 0
    const badge = $('debug'); badge.hidden = false
    const paint = () => { badge.textContent = ES.demo.errors(errors); badge.classList.toggle('err', errors > 0) }
    window.addEventListener('error', () => { errors++; paint() })
    window.addEventListener('unhandledrejection', () => { errors++; paint() })
    paint()
  }

  reset(true)
  if (params.has('selftest')) {
    const t = document.createElement('script')
    t.src = 'tools/selftest.js'
    document.body.appendChild(t)
  }
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('preload')))
})()
