// A made-up restaurant for the video, saved through the API like any other data.
// The days depend on when it runs, so a video can be recorded on any date.
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'

export const MANAGER_PIN = '1234'

const MENU = [
  ['Desayunos', 'orange', [
    ['Salteña de carne', 800, true], ['Salteña de pollo', 800], ['Api con pastel', 1500, true], ['Café con leche', 1000],
    ['Sándwich de palta', 1400],
  ]],
  ['Sopas', 'mustard', [
    ['Sopa de maní', 1800, true], ['Chairo paceño', 2000], ['Fricasé', 3500, true], ['Sopa de quinua', 1600],
  ]],
  ['Segundos', 'red', [
    ['Pique macho', 6500, true], ['Silpancho', 3800, true], ['Sajta de pollo', 3500], ['Falso conejo', 3200],
    ['Milanesa de pollo', 3400], ['Trucha frita', 5500], ['Charque de res', 5800],
  ]],
  ['Postres', 'pink', [['Helado de canela', 1200], ['Arroz con leche', 1000], ['Flan casero', 1200]]],
  ['Bebidas', 'blue', [
    ['Mocochinchi', 700, true], ['Limonada', 1000, true], ['Jugo de maracuyá', 1200], ['Agua mineral', 800], ['Gaseosa', 900],
    ['Té de coca', 600],
  ]],
]
const SOLD_OUT = 'Trucha frita'

const TABLES = [
  ['Mesa 1', 2], ['Mesa 2', 2], ['Mesa 3', 4], ['Mesa 4', 4], ['Mesa 5', 4], ['Mesa 6', 4], ['Mesa 7', 6], ['Mesa 8', 6],
  ['Terraza 1', 4], ['Terraza 2', 6],
]

// The oldest first. Each goes on until its status.
const ORDERS = [
  ['Julia', 'dine_in', [['Sopa de maní', 2], ['Limonada', 2]], ['preparing', 'ready', 'delivered']],
  ['Don Ramiro', 'dine_in', [['Fricasé', 1], ['Mocochinchi', 1]], ['preparing', 'ready']],
  ['Patricia', 'takeaway', [['Silpancho', 2], ['Gaseosa', 2]], ['preparing']],
  ['Óscar', 'dine_in', [['Pique macho', 1, 'poco picante'], ['Limonada', 3]], []],
  ['Lucía', 'takeaway', [['Salteña de carne', 6]], []],
]

const TODAY = [
  ['Familia Rojas', '71540023', '12:30', 5, ['Mesa 7'], 'silla para bebé', 'arrived'],
  ['Hernán Vaca', '72098841', '13:00', 2, ['Mesa 1']],
  ['Oficina Andina', '2 244 7810', '13:30', 10, ['Mesa 8', 'Mesa 3'], 'factura a nombre de la empresa'],
  ['Carla Méndez', '70712345', '19:30', 4, ['Mesa 4'], 'mesa cerca de la ventana'],
  ['Rodrigo Salazar', '76633410', '20:00', 2, ['Mesa 2']],
  ['Silvia Torrez', '69812207', '20:30', 6, ['Terraza 2'], 'aniversario'],
  ['Diego Arce', '73255190', '21:00', null, ['Mesa 5']],
]
/** It leaves Mesa 4 and Mesa 5, of 4 seats, for the call in the video. */
const SATURDAY = [
  ['Marta Flores', '70155326', '19:00', 6, ['Terraza 2'], 'cumpleaños de su mamá'],
  ['Pablo Nina', '77788012', '19:30', 2, ['Mesa 1']],
  ['Gabriela Soto', '71920045', '20:00', 4, ['Mesa 3']],
  ['Familia Choque', '2 278 1194', '20:30', 4, ['Terraza 1']],
]

/** So that turning dinner off leaves something to see that day. */
const SUNDAY = [['Rosario Apaza', '70618834', '12:30', 6, ['Mesa 7'], 'almuerzo familiar']]

function addDays(day, days) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** At least two days ahead, so that it is never today or tomorrow. */
function nextSaturday(today) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
  const days = (6 - weekday + 7) % 7
  return addDays(today, days < 2 ? days + 7 : days)
}

export async function seed({ baseUrl, token, backupFolder }) {
  async function send(method, path, body, headers = {}) {
    const response = await fetch(baseUrl + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`)
    return text ? JSON.parse(text) : undefined
  }

  // Without a PIN, as in the setup: there is no manager yet.
  const manage = { 'X-Manage': (await send('POST', '/api/manage', {})).token }
  await send('POST', '/api/employees', { name: 'Marcelo', role: 'manager', pin: MANAGER_PIN }, manage)
  const ana = (await send('POST', '/api/employees', { name: 'Ana', role: 'receptionist' }, manage)).id
  const luis = (await send('POST', '/api/employees', { name: 'Luis', role: 'receptionist' }, manage)).id
  // Only one at a time: whoever signs in takes the place of the one before.
  let session
  async function as(employeeId) {
    if (session?.employeeId !== employeeId) session = await send('POST', '/api/session', { employeeId })
    return { 'X-Session': session.token }
  }

  await send('PUT', '/api/restaurant', { name: 'Restaurante El Molle' }, manage)
  const dishes = {}
  for (const [name, color, items] of MENU) {
    const categoryId = (await send('POST', '/api/menu/categories', { name, color }, manage)).id
    for (const [dish, priceCentavos, popular = false] of items) {
      const item = { name: dish, categoryId, priceCentavos, popular, soldOut: dish === SOLD_OUT }
      dishes[dish] = { id: (await send('POST', '/api/menu/items', item, manage)).id, priceCentavos }
    }
  }
  const tables = {}
  for (const [name, seats] of TABLES) tables[name] = (await send('POST', '/api/tables', { name, seats }, manage)).id

  for (const [i, [customerName, service, lines, statuses]] of ORDERS.entries()) {
    const order = await send('POST', '/api/orders', {
      idempotencyKey: newKey(),
      customerName,
      service,
      lines: lines.map(([dish, quantity, note = '']) => ({ itemId: dishes[dish].id, quantity, note })),
      totalCentavos: lines.reduce((sum, [dish, quantity]) => sum + dishes[dish].priceCentavos * quantity, 0),
    }, await as(i % 2 ? luis : ana))
    for (const to of statuses) await send('POST', `/api/orders/${order.id}/status`, { to }, await as(ana))
  }

  const { today } = await send('GET', '/api/reservations')
  const saturday = nextSaturday(today)
  for (const [day, reservations] of [[today, TODAY], [saturday, SATURDAY], [addDays(saturday, 1), SUNDAY]]) {
    for (const [i, [customerName, phone, time, people, names, note = '', to]] of reservations.entries()) {
      const taken = await send('POST', '/api/reservations', {
        idempotencyKey: newKey(), customerName, phone, day, time, people, tableIds: names.map((name) => tables[name]), note,
      }, await as(i % 2 ? luis : ana))
      if (to) await send('POST', `/api/reservations/${taken.id}/status`, { to }, await as(ana))
    }
  }

  // Last, so the copy that Administrar shows has everything.
  mkdirSync(backupFolder, { recursive: true })
  await send('PUT', '/api/backups/settings', { folder: backupFolder }, manage)
  await send('POST', '/api/backups', undefined, manage)
  await send('DELETE', '/api/manage', undefined, manage)
  await send('DELETE', '/api/session', undefined, await as(ana))
  return { today, saturday }
}

const newKey = () => randomUUID().replaceAll('-', '')
