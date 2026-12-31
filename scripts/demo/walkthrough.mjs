// What the video shows, scene by scene: a quick tour of the app and then, slowly,
// the reservations. The texts are the ones of src/strings/es.ts.
import { MANAGER_PIN } from './seed.mjs'

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]
const CALLER = 'Familia Quispe'
const JOINED = ['Mesa 4', 'Mesa 5']

const button = (page, name, options = { exact: true }) => page.getByRole('button', { name, ...options })
/** A dish says its price too, and how many there are in the order. */
const dish = (page, name) => page.locator('button[id^="dish-"]').filter({ hasText: name })
const reservation = (page, name) => page.getByRole('row').filter({ hasText: name })

export async function signIn({ click, look, shot, page }) {
  await look()
  await shot('who')
  await click(page.getByRole('dialog').getByRole('button', { name: 'Ana' }))
}

async function takeOrder({ click, type, beat, look, shot, page }) {
  await look()
  await shot('menu')
  const categories = page.getByRole('group', { name: 'Categorías del menú' })
  await click(categories.getByRole('button', { name: 'Sopas' }))
  await click(categories.getByRole('button', { name: 'Segundos' }))
  await click(dish(page, 'Silpancho'))
  await click(dish(page, 'Silpancho'))
  await click(categories.getByRole('button', { name: 'Bebidas' }))
  await click(dish(page, 'Jugo de maracuyá'))
  await type(page.getByLabel('Buscar producto'), 'palta')
  await click(dish(page, 'Sándwich de palta'))
  await shot('search')
  await click(button(page, 'Agregar nota: Silpancho'))
  await click(button(page, 'sin cebolla'))
  await beat()
  await click(button(page, 'Guardar'))
  await type(page.getByPlaceholder('Nombre del cliente'), 'Verónica')
  await click(page.getByText('Para llevar', { exact: true }).and(page.locator('label')))
  await look()
  await shot('order')
  await click(button(page, /^Registrar · /, {}))
  await look(1.5)
  await shot('registered')
}

async function followOrders({ click, look, shot, page }) {
  await click(button(page, 'Empezar a preparar: pedido #4'))
  await look()
  await click(button(page, 'Marcar listo: pedido #4'))
  await look()
  await shot('moved')
  await click(button(page, 'Más opciones del pedido #4'))
  await click(page.getByRole('menuitem', { name: 'Ver ticket' }))
  await look(1.7)
  await shot('ticket')
  await page.keyboard.press('Escape')
  await look(0.5)
}

async function manage({ click, beat, look, scroll, shot, page }) {
  await click(button(page, 'Administrar'))
  await beat()
  await shot('pin')
  for (const digit of MANAGER_PIN) {
    await page.keyboard.press(digit)
    await beat(0.4)
  }
  const sections = page.getByRole('navigation', { name: 'Administrar' })
  await sections.waitFor()
  await look(1.2)
  await shot('items')
  for (const name of ['Categorías', 'Mesas', 'Empleados', 'Talonarios', 'Copias de seguridad', 'Ajustes']) {
    await click(sections.getByRole('button', { name, exact: true }))
    await look()
    await shot(name.split(' ')[0].toLowerCase())
  }
  await scroll(page.getByRole('heading', { name: 'Ticket', exact: true }), 'bottom')
  await click(sections.getByRole('button', { name: 'Volver a pedidos' }))
  await look()
}

async function seeTheDay({ click, look, scroll, shot, page }) {
  await click(page.getByRole('button', { name: /^Reservas/ }))
  const last = reservation(page, 'Diego Arce')
  await last.waitFor()
  await look(1.5)
  await shot('today')
  await scroll(last, 'bottom')
  await look()
  await shot('today-end')
  await scroll(last, 'top')
}

async function takeCall({ click, type, look, scroll, shot, page }, { today, saturday }) {
  await click(button(page, 'Nueva reserva'))
  const form = page.getByRole('dialog', { name: 'Nueva reserva' })
  await look(0.6)
  await type(form.getByLabel('Nombre del cliente'), CALLER)
  await type(form.getByLabel('Teléfono'), '71234567')
  await chooseDay({ click, look, shot, page }, form, today, saturday)
  await type(form.getByLabel('Hora', { exact: true }), '20:00')
  await look()
  await shot('read-back')
  await type(form.getByLabel('Personas'), '8')
  await scroll(form.getByLabel('Personas'), 'bottom')
  await form.getByText('Ninguna mesa libre tiene 8 lugares').waitFor()
  await look(1.3)
  await shot('join')
  for (const name of JOINED) await click(table(form, name))
  await form.getByText('Caben todos').waitFor()
  await look()
  await type(form.getByLabel('Nota'), 'cumpleaños')
  await look(0.6)
  await shot('call')
  await click(button(form, 'Reservar'))
  await reservation(page, CALLER).waitFor()
  await look(1.6)
  await shot('taken')
}

const table = (form, name) => form.locator('label').filter({ hasText: name })

async function chooseDay({ click, look, shot, page }, form, today, day) {
  await click(form.getByRole('button', { name: /^Elegir el día/ }))
  await look(0.6)
  const calendar = page.getByRole('dialog', { name: 'Calendario' })
  if (day.slice(0, 7) !== today.slice(0, 7)) await click(button(calendar, 'Mes siguiente'))
  await shot('calendar')
  const date = new Date(`${day}T00:00:00Z`)
  const label = `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]}`
  await click(button(calendar, label))
}

/** The form opens on the day in view, which is that Saturday. */
async function neverTwice({ click, type, look, scroll, shot, page }) {
  await click(button(page, 'Nueva reserva'))
  const form = page.getByRole('dialog', { name: 'Nueva reserva' })
  await type(form.getByLabel('Hora', { exact: true }), '21:30')
  await type(form.getByLabel('Personas'), '4')
  await scroll(form.getByLabel('Personas'), 'bottom')
  await form.getByText('Caben todos').waitFor()
  for (const name of JOINED) {
    if (await table(form, name).count()) throw new Error(`${name} is offered again`)
  }
  await look(1.6)
  await shot('not-offered')
  await click(button(form, 'Volver'))
}

async function changeIt({ click, type, retype, look, shot, page }) {
  await type(page.getByLabel('Buscar por nombre o teléfono'), 'quispe')
  await page.getByRole('heading', { name: /Resultados/ }).waitFor()
  await reservation(page, CALLER).waitFor()
  await look()
  await shot('found')
  await click(button(page, `Más opciones: reserva de ${CALLER}`))
  await click(page.getByRole('menuitem', { name: 'Cambiar' }))
  const form = page.getByRole('dialog', { name: 'Cambiar reserva' })
  await look(0.6)
  await retype(form.getByLabel('Hora', { exact: true }), '21:00')
  await look(0.6)
  await shot('change')
  await click(button(form, 'Guardar cambios'))
  await reservation(page, CALLER).filter({ hasText: '21:00' }).waitFor()
  await look()
  await shot('changed')
  await click(button(page, 'Borrar búsqueda'))
  await look(0.6)
}

async function specialDay({ click, look, shot, page }) {
  await click(button(page, 'Día siguiente'))
  await look(0.6)
  await click(button(page, 'Horario'))
  const form = page.getByRole('dialog', { name: /^Horario del/ })
  await look()
  await click(form.getByRole('switch', { name: 'Cena' }))
  await look(0.6)
  await shot('hours')
  await click(button(form, 'Guardar'))
  await page.getByText('No se toman reservas para la cena.').waitFor()
  await look(1.3)
  await shot('no-dinner')
}

async function service({ click, type, beat, look, lookAtMost, scroll, shot, use, page }) {
  await click(button(page, 'Hoy'))
  const missing = reservation(page, 'Rodrigo Salazar')
  await missing.waitFor()
  // Or the message of what was done would cover them.
  await scroll(missing, 'bottom')
  await click(button(page, 'Más opciones: reserva de Rodrigo Salazar'))
  await click(page.getByRole('menuitem', { name: 'No vino' }))
  await button(page, 'Deshacer').waitFor()
  await shot('no-show')
  // It can be undone for five seconds.
  await lookAtMost(2200)
  await button(page, 'Deshacer').click()
  await missing.getByText('Reservada').waitFor()
  await look()
  await shot('undone')
  await click(button(page, 'Llegó: reserva de Carla Méndez'))
  await look()
  await shot('arrived')
  await click(button(page, 'Empezar pedido: reserva de Carla Méndez'))
  await look()
  await shot('order-of-carla')
  use('tour')
  await click(dish(page, 'Pique macho'))
  await click(dish(page, 'Sopa de maní'))
  await click(dish(page, 'Sopa de maní'))
  await type(page.getByLabel('Buscar producto'), 'limo')
  await click(dish(page, 'Limonada'))
  await beat()
  use('reservations')
  await click(button(page, /^Registrar · /, {}))
  await page.getByText(/Pedido #\d+ de Carla Méndez registrado/).first().waitFor()
  await look()
  await shot('end')
}

export const SCENES = [
  { name: 'who is working', part: 'tour', play: signIn },
  { name: 'take an order', part: 'tour', play: takeOrder },
  { name: 'today\'s orders', part: 'tour', play: followOrders },
  { name: 'manage', part: 'tour', play: manage },
  { name: 'the day at a glance', part: 'reservations', play: seeTheDay },
  { name: 'a phone call', part: 'reservations', play: takeCall },
  { name: 'never the same table twice', part: 'reservations', play: neverTwice },
  { name: 'the customer calls back', part: 'reservations', play: changeIt },
  { name: 'a special day', part: 'reservations', play: specialDay },
  { name: 'service', part: 'reservations', play: service },
]
