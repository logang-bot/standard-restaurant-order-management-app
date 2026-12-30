import { act, fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { putPlaces, stopWatchingMotions, watchMotions, type Motion } from '@/test/motions'
import { barForm, barLines, isBarInView, nameCustomer, openCounter, openPill, pills, register, search, tap, tile } from '@/test/orderView'
import { button, reduceMotion, settle } from '@/test/renderApp'

/** Also while it is being saved, when nobody can use it. */
const barTakesSpace = () => !barForm().closest('[hidden]')
/** The menu is 1000px wide, and 600 with the order at its side. */
const menuWidth = () => (barTakesSpace() ? 600 : 1000) - narrowerBy
let narrowerBy = 0

/** Where a browser would put a tile, by the columns that its list has. */
function placeOfTile(item: Element) {
  const list = item.parentElement as HTMLElement
  const columns = Number(/repeat\((\d+)/.exec(list.style.gridTemplateColumns)![1])
  const width = menuWidth() / columns
  const index = [...list.children].indexOf(item)
  const height = parseFloat(list.style.gridAutoRows)
  return new DOMRect((index % columns) * width, 100 + Math.floor(index / columns) * height, width, height)
}
const placeOfPrice = (item: Element) => {
  const { left, bottom, width } = placeOfTile(item)
  return new DOMRect(left, bottom - 30, width, 20)
}
/** One row of categories, or one below the other when there is less space. */
function placeOfPill(pill: Element) {
  const index = [...pill.parentElement!.children].indexOf(pill)
  return barTakesSpace() ? new DOMRect(0, index * 50, 90, 40) : new DOMRect(index * 100, 0, 90, 40)
}
/** A `DOMRect` has nothing of its own to compare. */
const sides = ({ left, top, width, height }: DOMRect) => [left, top, width, height]
const placeOfSearch = () => new DOMRect(menuWidth() - 200, 0, 200, 40)

let motions: Motion[]
let resized: (() => void)[]
/** Each element tells of its new size, as a browser does when the window changes. */
const resizeWindow = () => act(() => resized.forEach((tell) => tell()))

beforeEach(async () => {
  resized = []
  narrowerBy = 0
  vi.stubGlobal('ResizeObserver', class {
    constructor(tell: () => void) {
      resized.push(tell)
    }
    observe() {}
    disconnect() {}
  })
  FakeSocket.reset()
  reduceMotion()
  await openCounter(new FakeBackend())
  openPill('Platos')
  motions = watchMotions()
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(menuWidth)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(500)
  putPlaces((element) => {
    const item = element.closest('ul[aria-label="Productos"] > li')
    if (item && element.matches('[data-price]')) return placeOfPrice(item)
    if (item) return placeOfTile(item)
    // The menu, which is 800px tall.
    if (element.querySelector('ul[aria-label="Productos"]')) return new DOMRect(0, 0, menuWidth(), 800)
    if (element.matches('[role="group"] > button')) return placeOfPill(element)
    if (element.contains(search()) && element.matches('[data-glides]')) return placeOfSearch()
  })
  // The space of the menu is measured again, now that it has one.
  openPill('Bebidas')
  openPill('Platos')
  motions.length = 0
})
afterEach(stopWatchingMotions)

const glidesOf = (element: Element) => motions.filter((motion) => motion.element === element)
const glides = () => motions.filter(({ element }) => element.matches('[data-glides]'))
const itemOf = (name: string) => tile(name).closest('li')!
const surfaceOf = (name: string) => tile(name).querySelector('[data-glides="resize"]')!
const priceOf = (name: string) => tile(name).querySelector('[data-price]')!
const pillOf = (name: string) => pills().getByRole('button', { name: new RegExp(`^${name}`) })
const start = (element: Element) => glidesOf(element).at(-1)?.keyframes[0]!.transform

describe('when the order appears', () => {
  it('each dish glides from where it was, and from the size it had, to its new place', async () => {
    const before = placeOfTile(itemOf('Pique macho'))
    tap('Silpancho')
    await settle()
    const after = placeOfTile(itemOf('Pique macho'))
    expect(sides(after)).not.toEqual(sides(before))
    const [x, y] = [before.left - after.left, before.top - after.top]
    const [{ keyframes, options }] = glidesOf(tile('Pique macho')) as [Motion]
    // Its texts only move. A scale would stretch them.
    expect(keyframes.map(({ transform }) => transform)).toEqual([`translate(${x}px, ${y}px)`, 'none'])
    expect(start(surfaceOf('Pique macho'))).toBe(
      `translate(0px, 0px) scale(${before.width / after.width}, ${before.height / after.height})`,
    )
    // The price goes with the foot of the tile.
    expect(start(priceOf('Pique macho'))).toBe(`translate(0px, ${before.height - after.height}px)`)
    expect(options.duration).toBe(420)
  })

  it('the categories and the search glide too, and only move', async () => {
    tap('Silpancho')
    await settle()
    expect(start(pillOf('Platos'))).toBe('translate(100px, -50px)')
    expect(start(search().closest('[data-glides]')!)).toBe('translate(400px, 0px)')
  })

  it('what stays in its place is not animated', async () => {
    tap('Silpancho')
    await settle()
    expect(glidesOf(pillOf('Populares'))).toEqual([])
  })

  it('a dish that is still moving can be tapped', async () => {
    tap('Silpancho')
    await settle()
    tap('Pique macho')
    expect(barLines()).toEqual(['1× Silpancho', '1× Pique macho'])
  })
})

describe('when the order goes away', () => {
  it('dishes and categories glide back into its space', async () => {
    tap('Silpancho')
    await settle()
    motions.length = 0
    fireEvent.click(button('Quitar uno: Silpancho'))
    await settle()
    expect(isBarInView()).toBe(false)
    expect(start(pillOf('Platos'))).toBe('translate(-100px, 50px)')
    expect(glidesOf(tile('Pique macho'))).toHaveLength(1)
  })

  it('it does so after registering', async () => {
    tap('Silpancho')
    nameCustomer('Carla')
    await settle()
    motions.length = 0
    await register()
    expect(isBarInView()).toBe(false)
    expect(start(pillOf('Platos'))).toBe('translate(-100px, 50px)')
  })

  it('a glide that had not ended gives way to the new one', async () => {
    tap('Silpancho')
    await settle()
    const [first] = glidesOf(pillOf('Platos')) as [Motion]
    fireEvent.click(button('Quitar uno: Silpancho'))
    await settle()
    expect(first.cancelled).toBe(true)
  })
})

describe('nothing glides', () => {
  it('where it can not be seen, before or after', async () => {
    const seen = placeOfTile
    putPlaces((element) => {
      const item = element.closest('ul[aria-label="Productos"] > li')
      const { left, top, width, height } = item ? seen(item) : new DOMRect()
      if (item) return new DOMRect(left, top + 5000, width, height)
      if (element.querySelector('ul[aria-label="Productos"]')) return new DOMRect(0, 0, 1000, 800)
    })
    tap('Silpancho')
    await settle()
    expect(glidesOf(tile('Pique macho'))).toEqual([])
  })

  it('when another dish is added, or another category chosen', async () => {
    tap('Silpancho')
    await settle()
    motions.length = 0
    tap('Pique macho')
    openPill('Bebidas')
    await settle()
    expect(glides()).toEqual([])
  })

  it('when the window changes its size', async () => {
    const before = placeOfTile(itemOf('Salteña de carne'))
    narrowerBy = 500
    resizeWindow()
    await settle()
    expect(sides(placeOfTile(itemOf('Salteña de carne')))).not.toEqual(sides(before))
    expect(glides()).toEqual([])
  })

  it('with reduced motion', async () => {
    reduceMotion()
    tap('Silpancho')
    await settle()
    expect(motions).toEqual([])
  })
})
