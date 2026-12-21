/*
 * Mock data for the demo. seed(now) is pure and deterministic: the same
 * menu, people and queue every time, with times placed relative to `now`
 * so "hace 3 min" reads the same on every take.
 */
(function () {
  const MIN = 60000

  const SETTINGS = {
    restaurant: 'Sabores de Casa',
    ticketHeader: ['Comida casera', 'Av. 6 de Agosto 1234 · La Paz', 'Tel. 2 241 5566'],
    ticketFooter: '¡Gracias por su preferencia!',
    paperMm: 80,
    businessDayStartHour: 4,
    duplicateWindowMin: 15,
    queueOrder: 'ready-first', // or 'new-first'; Administrar → Ajustes
  }

  const EMPLOYEES = [
    { id: 'ana', name: 'Ana Quispe', short: 'Ana', role: 'receptionist' },
    { id: 'marcelo', name: 'Marcelo Choque', short: 'Marcelo', role: 'manager', pin: '1234' },
  ]

  // [id, name, price in centavos, popular?]
  const CATEGORIES = [
    { id: 'pastries', name: 'Salteñas', color: '#e07a1f', items: [
      ['beef-saltena', 'Salteña de carne', 800, true],
      ['chicken-saltena', 'Salteña de pollo', 800, true],
      ['spicy-saltena', 'Salteña picante', 950, false],
      ['cheese-empanada', 'Empanada de queso', 600, false],
      ['tucumana', 'Tucumana', 700, false],
    ] },
    { id: 'mains', name: 'Platos', color: '#d64545', items: [
      ['pique-macho', 'Pique macho', 6000, true],
      ['silpancho', 'Silpancho', 3500, true],
      ['chicken-sajta', 'Sajta de pollo', 3200, false],
      ['charque', 'Charque kan', 4000, false],
      ['fricase', 'Fricasé', 4000, false],
      ['majadito', 'Majadito', 3000, false],
      ['chicharron', 'Chicharrón', 4500, false],
      ['fried-chicken', 'Pollo broaster', 2800, false],
    ] },
    { id: 'soups', name: 'Sopas', color: '#c99a06', items: [
      ['peanut-soup', 'Sopa de maní', 1500, true],
      ['chairo', 'Chairo', 1800, false],
      ['quinoa-soup', 'Sopa de quinua', 1400, false],
    ] },
    { id: 'sandwiches', name: 'Sándwiches', color: '#8c5a3c', items: [
      ['chola-sandwich', 'Sándwich de chola', 1500, true],
      ['steak-sandwich', 'Lomito', 2500, false],
      ['burger', 'Hamburguesa clásica', 2000, false],
      ['choripan', 'Choripán', 1500, false],
    ] },
    { id: 'drinks', name: 'Bebidas', color: '#2f80c9', items: [
      ['api-morado', 'Api morado', 650, true],
      ['mocochinchi', 'Mocochinchi', 500, true],
      ['flaxseed-drink', 'Jugo de linaza', 500, false],
      ['cola', 'Coca-Cola 500 ml', 800, true],
      ['water', 'Agua sin gas', 500, false],
      ['coffee', 'Café', 700, false],
      ['tea', 'Té', 400, false],
      ['orange-juice', 'Jugo de naranja', 1000, false],
      ['lemonade', 'Limonada', 800, false],
      ['somo', 'Somó', 600, false],
    ] },
    { id: 'desserts', name: 'Postres', color: '#9a5bd0', items: [
      ['bunuelos', 'Buñuelos con miel', 1000, true],
      ['cinnamon-ice-cream', 'Helado de canela', 800, false],
      ['flan', 'Flan casero', 800, false],
      ['jelly', 'Gelatina', 500, false],
      ['rice-pudding', 'Arroz con leche', 700, false],
    ] },
  ]

  // Shown in Manage only (not on the tiles), design §4.
  const DESCRIPTIONS = {
    'beef-saltena': 'Masa horneada rellena de carne de res jugosa, papa, arveja y huevo.',
    'chicken-saltena': 'Masa horneada rellena de pollo, papa, arveja y aceituna.',
    'spicy-saltena': 'Salteña de carne con ají colorado, para los que la prefieren bien picante.',
    'cheese-empanada': 'Empanada frita rellena de queso, espolvoreada con azúcar.',
    'tucumana': 'Empanada frita de carne y huevo, servida con salsas.',
    'pique-macho': 'Carne de res, salchicha, papas fritas, tomate, cebolla y locoto. Para compartir.',
    'silpancho': 'Carne apanada sobre arroz y papa, con huevo frito y ensalada de tomate y cebolla.',
    'chicken-sajta': 'Pollo en salsa de ají amarillo con chuño phuti y papa.',
    'charque': 'Charque de llama deshilachado con mote, papa, huevo y queso.',
    'fricase': 'Cerdo en caldo de ají amarillo con mote y chuño.',
    'majadito': 'Arroz graneado con charque, plátano frito y huevo.',
    'chicharron': 'Cerdo frito en su propia grasa, con mote y llajua.',
    'fried-chicken': 'Presa de pollo crocante con arroz y papas fritas.',
    'peanut-soup': 'Sopa de maní con fideo y papas fritas por encima.',
    'chairo': 'Sopa paceña de chuño, mote, carne y verduras.',
    'quinoa-soup': 'Sopa de quinua con verduras y carne de res.',
    'chola-sandwich': 'Pan de batalla con pierna de cerdo, cebolla, locoto y escabeche.',
    'steak-sandwich': 'Lomo de res a la plancha con lechuga, tomate y papas fritas.',
    'burger': 'Carne de res, queso, lechuga y tomate, con papas fritas.',
    'choripan': 'Chorizo chuquisaqueño a la parrilla en pan con salsas.',
    'api-morado': 'Bebida caliente de maíz morado con canela y clavo.',
    'mocochinchi': 'Refresco de durazno deshidratado con canela.',
    'flaxseed-drink': 'Jugo de linaza con limón, frío.',
    'cola': 'Botella de 500 ml, fría.',
    'water': 'Botella de 500 ml.',
    'coffee': 'Café pasado de los Yungas.',
    'tea': 'Té negro o de manzanilla.',
    'orange-juice': 'Jugo de naranja exprimido al momento.',
    'lemonade': 'Limonada natural con hielo.',
    'somo': 'Refresco de maíz blanco, típico del sur.',
    'bunuelos': 'Buñuelos fritos con miel de caña.',
    'cinnamon-ice-cream': 'Helado de canela de La Paz, en vaso.',
    'flan': 'Flan de huevo con caramelo.',
    'jelly': 'Gelatina de frutilla.',
    'rice-pudding': 'Arroz con leche, canela y pasas.',
  }
  const SHORT_NAMES = { 'beef-saltena': 'Salt. carne', 'chicken-saltena': 'Salt. pollo', 'spicy-saltena': 'Salt. picante', 'chola-sandwich': 'Sand. chola', 'cinnamon-ice-cream': 'Helado canela' }

  const POPULAR_ORDER = ['beef-saltena', 'chicken-saltena', 'pique-macho', 'silpancho', 'peanut-soup', 'chola-sandwich', 'api-morado', 'mocochinchi', 'cola', 'bunuelos']
  const SOLD_OUT = ['chairo']

  // num, customer, lines [[itemId, qty, note?]], minutes ago, by, status, extra
  const QUEUE = [
    [1, 'Rosa', [['beef-saltena', 2], ['api-morado', 1]], 41, 'ana', 'delivered', { doneMinAgo: 4 }],
    [2, 'Jorge', [['silpancho', 1], ['cola', 1]], 36, 'ana', 'cancelled', { reason: 'El cliente se fue', doneMinAgo: 30 }],
    [3, 'Valeria', [['peanut-soup', 1], ['majadito', 1], ['mocochinchi', 1]], 29, 'marcelo', 'ready', {}],
    [4, 'Don Hugo', [['pique-macho', 1, 'poco picante'], ['cola', 2]], 22, 'ana', 'preparing', {}],
    [5, 'Mariela', [['chicken-saltena', 3], ['flaxseed-drink', 1]], 16, 'ana', 'preparing', {}],
    [6, 'Luis', [['chola-sandwich', 1, 'sin cebolla'], ['api-morado', 1]], 11, 'ana', 'new', {}],
    [7, 'Doña Elena', [['charque', 1], ['quinoa-soup', 1]], 7, 'ana', 'new', {}],
    [8, 'Carla', [['chicken-saltena', 2], ['mocochinchi', 1]], 3, 'marcelo', 'new', {}],
  ]

  function seed(nowMs) {
    const categories = CATEGORIES.map((c, ci) => ({ id: c.id, name: c.name, color: c.color, order: ci, active: true }))
    const items = {}
    CATEGORIES.forEach((c) =>
      c.items.forEach(([id, name, price, popular], i) => {
        items[id] = { id, name, price, popular, cat: c.id, order: i, soldOut: SOLD_OUT.includes(id), active: true, description: DESCRIPTIONS[id] || '', shortName: SHORT_NAMES[id] || '' }
      }),
    )
    const orders = QUEUE.map(([num, customer, lines, minAgo, by, status, extra]) => {
      const at = nowMs - minAgo * MIN
      const ls = lines.map(([itemId, qty, note]) => ({
        itemId, qty, note: note || '', name: items[itemId].name, price: items[itemId].price,
      }))
      return {
        id: `o${num}`, num, customer, lines: ls, at, by, status,
        total: ls.reduce((s, l) => s + l.price * l.qty, 0),
        reason: extra.reason || '',
        changedAt: extra.doneMinAgo != null ? nowMs - extra.doneMinAgo * MIN : at,
        prints: 1, // every order printed its ticket when it was registered
      }
    })
    return {
      settings: { ...SETTINGS },
      employees: EMPLOYEES.map((e) => ({ ...e })),
      categories,
      items,
      popular: POPULAR_ORDER.slice(),
      orders,
      nextNum: 9,
      currentUser: 'ana',
    }
  }

  // Colours offered when creating or recolouring a category.
  const CATEGORY_COLORS = ['#e07a1f', '#d64545', '#c99a06', '#8c5a3c', '#2f80c9', '#9a5bd0', '#1f9d77', '#d9468f']

  window.DEMO_DATA = { seed, CATEGORY_COLORS }
})()
