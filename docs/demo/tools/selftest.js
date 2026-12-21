/*
 * Self-test for a real browser engine, loaded only with ?selftest (never during a recording).
 * Every click goes to the element the browser finds at the centre of the target
 * (elementFromPoint), so anything covering a control is reported as "covered by …".
 *
 * Options work after ? or # (WebKit drops the query string of file:// URLs).
 *   ?selftest          run the whole script and show the results panel
 *   ?selftest=live     run the whole script at human speed with animations on (watch it)
 *   ?selftest=<stop>   run up to a state and leave it on screen for a screenshot:
 *                      bar, note, toast, dup, more, cancel, ticket, printed, pin, pinwrong, items, itemform,
 *                      itemerrors, categories, catform, talonarios, settings, soldout, search
 * Timers up to 1 s run immediately and transitions are off, so it finishes before the
 * load event and a headless screenshot captures the end state.
 */
(function () {
  'use strict'
  const stop = new URLSearchParams(location.search.slice(1) + '&' + location.hash.slice(1)).get('selftest') || 'all'
  const results = []
  const live = stop === 'live'
  const realTimeout = window.setTimeout
  let errors = 0
  window.addEventListener('error', () => errors++)
  if (!live) {
    window.setTimeout = (fn, ms, ...a) => (ms <= 1000 ? (fn(...a), 0) : realTimeout(fn, ms, ...a))
    document.documentElement.classList.add('preload')
    const still = document.createElement('style') // end states only, so screenshots show the result
    still.textContent = '*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition: none !important; }'
    document.head.appendChild(still)
    window.Element.prototype.animate = undefined // finish animations instantly
  }
  // Live mode waits between actions; otherwise everything runs before the load event.
  const pause = (ms = 700) => (live ? new Promise((r) => realTimeout(r, ms)) : Promise.resolve())

  const $ = (s) => document.querySelector(s)
  const $$ = (s) => [...document.querySelectorAll(s)]
  class Stop extends Error {}

  async function click(target, name) {
    await pause()
    const el = typeof target === 'string' ? $(target) : target
    if (!el) { results.push(['FAIL', name, 'not found']); return }
    el.scrollIntoView({ block: 'nearest', behavior: 'instant' }) // the queue scrolls smoothly; don't measure mid-scroll
    if (live) await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (!hit || !(hit === el || el.contains(hit))) {
      results.push(['FAIL', name, 'covered by ' + (hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : 'nothing')])
      return
    }
    // Live mode presses like a mouse first, so dialogs zoom out of the button that opened them.
    const ev = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }
    if (live) hit.dispatchEvent(new PointerEvent('pointerdown', { ...ev, pointerType: 'mouse' }))
    hit.dispatchEvent(new MouseEvent('click', ev))
    results.push(['ok', name])
  }
  function type(sel, text) { const i = $(sel); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })) }
  function key(k, opts = {}) { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...opts })) }
  function expect(cond, name, detail = '') { results.push([cond ? 'ok' : 'FAIL', name, cond ? '' : detail]) }
  function at(name) { if (stop === name) throw new Stop() }

  async function run() {
  try {
    // 1. the queue: Listos primero by default, "Siguiente" on the oldest New order
    expect($('#qlist .card').dataset.status === 'ready', 'Listos primero by default', $('#qlist .card').dataset.status)
    expect($('.card.is-next').dataset.status === 'new', 'Siguiente on oldest New', $('.card.is-next').textContent.slice(0, 40))
    // 2. register an order
    await click('.tile[data-id="beef-saltena"]', 'tile Salteña de carne')
    await click('.tile[data-id="beef-saltena"]', 'tile +1')
    await click('.pill[data-tab="mains"]', 'category Platos')
    await click('.tile[data-id="silpancho"]', 'tile Silpancho')
    await pause(); key('l'); await pause(250); key('i'); await pause(250); key('m')
    expect($$('.tile').length === 1, 'type-to-find "lim"', $$('.tile').length + ' tiles')
    await click('.tile[data-id="lemonade"]', 'tile Limonada')
    key('Escape')
    await click($$('.chip')[1].querySelector('[data-note]'), 'note button')
    at('note')
    await click($$('.notepop .sug')[0], 'note suggestion')
    await click('.notepop [data-act="save"]', 'save note')
    expect(!!$('.chip .note'), 'note shown on chip')
    type('#cust', 'Fernando')
    at('bar')
    await click('#reg', 'Registrar')
    expect(/#9/.test($('#toastMsg').textContent), 'toast #9', $('#toastMsg').textContent)
    expect($('#printToast').classList.contains('show') && /N° 9/.test($('#printMsg').textContent), 'auto-print notice', $('#printMsg').textContent)
    expect(/pedido/i.test($('#toastAction').textContent), 'Deshacer pedido label', $('#toastAction').textContent)
    at('toast')
    await click('#toastAction', 'Deshacer pedido')
    expect($('#printToast').classList.contains('show'), 'print notice stays after undo')
    expect(/Bote el ticket/.test($('#toastMsg').textContent), 'discard-ticket reminder', $('#toastMsg').textContent)
    expect($$('.chip').length === 3, 'undo restores draft')
    await click('#reg', 'Registrar again (#10)')
    // 3. duplicate
    await click('.tile[data-id="chicken-saltena"]', 'tile Salteña de pollo')
    type('#cust', 'carla')
    await click('#reg', 'Registrar Carla')
    expect(!!$('.dialog h2'), 'duplicate dialog')
    at('dup')
    await click('.dialog [data-act="show"]', 'Ver pedido existente')
    // 5. queue
    const movedId = $('.card.is-next').dataset.id
    await click('.card.is-next [data-next]', 'Empezar a preparar')
    expect(/Preparando/.test($('#toastMsg').textContent) && /Deshacer/.test($('#toastAction').textContent), 'status change: toast with Deshacer', $('#toastMsg').textContent)
    await click('#toastAction', 'Deshacer status change')
    expect($(`.card[data-id="${movedId}"]`).dataset.status === 'new', 'undo puts the order back to Nuevo')
    await click('.card.is-next [data-next]', 'Empezar a preparar again')
    if (!live) { // a second click right away (a double-click) must not move the card that slid under it
      const other = $('.card.is-next')
      const st = other.dataset.status
      await click('.card.is-next [data-next]', 'double-click second click')
      expect($(`.card[data-id="${other.dataset.id}"]`).dataset.status === st, 'double-click ignored')
    }
    await click('.card.is-next [data-more]', '⋯ menu')
    at('more')
    await click('.pop [data-act="cancel"]', 'Anular pedido')
    await click('.dialog [data-act="ok"]', 'Anular without reason')
    expect(!!$('#reasonErr').textContent, 'reason required')
    await click($$('.reasons .sug')[0], 'reason chip')
    at('cancel')
    await click('.dialog [data-act="ok"]', 'Anular with reason')
    // 8. ticket
    await click($$('.card[data-id] [data-more]')[0], '⋯ menu (first card)')
    await click('.pop [data-act="ticket"]', 'Ver ticket')
    expect(!!$('.paper'), 'ticket shown')
    at('ticket')
    expect(/copia/i.test($('.dialog [data-act="print"]').textContent), 'already printed on register → Imprimir copia')
    await click('.dialog [data-act="print"]', 'Imprimir copia')
    await pause(2600)
    expect(/impreso/.test($('#pStatus').textContent), 'printed status', $('#pStatus').textContent)
    expect(!!$('.paper .copy'), 'COPIA on reprint')
    at('printed')
    await click('.dialog [data-act="pdf"]', 'Generar PDF')
    await pause(1200)
    await click('.dialog [data-act="close"]', 'close ticket')
    // 6. sold out
    $('.tile[data-id="pique-macho"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    at('soldout')
    await click('.dialog [data-act="yes"]', 'Marcar agotado')
    expect($('.tile[data-id="pique-macho"]').classList.contains('out'), 'tile greyed out')
    // 7. search
    type('#qsearch', '#3')
    expect($$('#qlist .card').length === 1, 'search #3')
    type('#qsearch', 'elena')
    at('search')
    expect($$('#qlist .card').length === 1, 'search elena')
    type('#qsearch', '')
    // user switch
    await click('#userBtn', 'user button')
    await click($$('.pop [data-id]')[1], 'switch to Marcelo')
    expect(/Marcelo/.test($('#userBtn').textContent), 'header shows Marcelo')
    // 9. manage
    await click('#manageBtn', 'Administrar')
    at('pin')
    for (const k of ['1', '2', '3', '5']) await click(`.key[data-k="${k}"]`, 'wrong PIN ' + k)
    expect(!!$('.dialog.pin-bad'), 'wrong PIN: card turns red')
    expect(/incorrecto/.test($('#pinMsg').textContent), 'wrong PIN message', $('#pinMsg').textContent)
    expect(!$('.dots span.on'), 'wrong PIN clears the dots')
    at('pinwrong')
    await pause(1400)
    for (const k of ['1', '2', '3', '4']) await click(`.key[data-k="${k}"]`, 'PIN ' + k)
    await pause(1200) // live mode: the success view shows ~0.7 s before Administrar opens
    expect(!$('#manageView').hidden, 'manage open')
    at('items')
    await click('[data-act="new"]', 'Nuevo plato')
    await click('.dialog [data-act="save"]', 'save empty item')
    expect(!!$('#fNameErr').textContent && !!$('#fPriceErr').textContent, 'item validation under each field')
    at('itemerrors')
    type('#fName', 'Salteña de queso')
    type('#fPrice', '9,50')
    await click('.cat-opt[data-cat="pastries"]', 'category chip')
    await click('[data-switch="popular"]', 'popular switch')
    at('itemform')
    await click('.dialog [data-act="save"]', 'save item')
    expect(/Salteña de queso/.test($('.table').textContent), 'new item listed')
    await click($$('tr[data-id] [data-edit]')[0], 'edit first item')
    type('#fPrice', '8,50')
    await click('.dialog [data-act="save"]', 'save price')
    await click('.m-nav [data-tab="categories"]', 'Categorías')
    at('categories')
    await click('[data-act="new"]', 'Nueva categoría')
    type('#cName', 'Desayunos')
    await click($$('.swatch')[6], 'colour')
    at('catform')
    await click('.dialog [data-act="save"]', 'create category')
    expect(/Desayunos/.test($('.table').textContent), 'category listed')
    await click('.m-nav [data-tab="talonarios"]', 'Talonarios')
    at('talonarios')
    await click('.m-nav [data-tab="settings"]', 'Ajustes')
    at('settings')
    // Clicks inside a page update it in place: same page element, same scroll position
    await click('.m-nav [data-tab="items"]', 'Platos')
    const page = $('#mMain')
    await click('.m-filters [data-cat="drinks"]', 'filter Bebidas')
    expect($('#mMain') === page, 'filter keeps the page (no re-fade)')
    await click('.m-filters [data-cat="all"]', 'filter Todos')
    page.scrollTop = 300
    const top = page.scrollTop
    const visibleStar = () => $$('tr[data-id] [data-star]').find((b) => { const r = b.getBoundingClientRect(); return r.top > 200 && r.bottom < innerHeight - 50 })
    const star = visibleStar()
    await click(star, 'toggle ★ (visible row)')
    expect($('#mMain') === page && page.scrollTop === top, 'star keeps the page and scroll', `${top} → ${page.scrollTop}`)
    await click(visibleStar(), 'toggle ★ back')
    await click('.m-nav [data-tab="settings"]', 'Ajustes again')
    await click('[data-order="new-first"]', 'Nuevos primero')
    expect($('[data-order="new-first"]').classList.contains('on'), 'option selected')
    await click('#manageBtn', 'Volver a pedidos')
    expect($('#qlist .card').dataset.status === 'new', 'queue reordered: Nuevos primero', $('#qlist .card').dataset.status)
    expect(!!$('.pill[data-tab="category-7"]'), 'new category on order screen')
    expect(/Salteña de queso/.test($('#grid').textContent), 'new item in Populares')
    // style toggle (Alt+Shift+T) and back
    const theme0 = document.documentElement.dataset.theme
    await pause(); key('T', { altKey: true, shiftKey: true, code: 'KeyT' })
    expect(document.documentElement.dataset.theme !== theme0 && /style=/.test(location.hash), 'Alt+Shift+T switches style', document.documentElement.dataset.theme)
    await pause(); key('T', { altKey: true, shiftKey: true, code: 'KeyT' })
    expect(document.documentElement.dataset.theme === (theme0 === 'warm' ? 'warm' : 'crisp'), 'Alt+Shift+T switches back')
    // reset
    await pause(); key('R', { altKey: true, shiftKey: true, code: 'KeyR' }); await pause()
    expect($$('#qlist .card').length === 8 && !$('.pill[data-tab="category-7"]'), 'reset restores seed')
    expect($('#qlist .card').dataset.status === 'ready', 'reset restores Listos primero')
  } catch (e) {
    if (!(e instanceof Stop)) results.push(['FAIL', 'exception', e.message])
  }

  window.setTimeout = realTimeout
  if (live) await pause(1500)
  if (errors) results.push(['FAIL', 'script errors', String(errors)])
  if (stop !== 'all' && !live) return
  const fails = results.filter((r) => r[0] !== 'ok')
  const panel = document.createElement('pre')
  panel.style.cssText = 'position:fixed;left:8px;top:8px;z-index:100;max-height:96vh;overflow:auto;margin:0;padding:12px;background:#111;color:#dfe;font:12px/1.45 monospace;border-radius:8px;opacity:.95'
  panel.textContent = `SELFTEST ${fails.length ? 'FAILED' : 'PASSED'} — ${results.length - fails.length}/${results.length} ok\n` +
    (fails.length ? fails : results.slice(-12)).map((r) => `${r[0] === 'ok' ? '  ok ' : 'FAIL '} ${r[1]}${r[2] ? ' — ' + r[2] : ''}`).join('\n')
  document.body.appendChild(panel)
  }
  run()
})()
