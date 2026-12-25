import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { button, layOutRows, moveWithKeys } from '@/test/renderApp'
import { SortableRow, SortableRows } from './SortableRows'

const ENTRIES = ['A', 'B', 'C', 'D'].map((name, i) => ({ id: i + 1, name }))

let undo: () => void
const onMove = vi.fn<(id: number, beforeId: number | null) => Promise<void>>()

beforeEach(() => {
  undo = layOutRows()
  onMove.mockReset().mockResolvedValue()
  render(
    <SortableRows entries={ENTRIES} onMove={onMove}>
      {(entries) => (
        <table>
          <tbody>
            {entries.map((entry) => (
              <SortableRow key={entry.id} entry={entry}>
                <td>{entry.name}</td>
              </SortableRow>
            ))}
          </tbody>
        </table>
      )}
    </SortableRows>,
  )
})
afterEach(() => undo())

const order = () => screen.getAllByRole('row').map((r) => r.textContent).join('')

describe('SortableRows', () => {
  it('names each handle and explains it in Spanish', () => {
    expect(button('Mover B')).toHaveAttribute('aria-roledescription', 'fila que se puede mover')
    expect(button('Mover B')).toHaveAccessibleDescription(/Presione espacio para levantar la fila/)
  })

  it.each([
    ['B', 1, 2, 4],
    ['D', -1, 4, 3],
    ['C', -2, 3, 1],
    ['A', 3, 1, null],
  ])('reports moving %s by %i once, with what follows it', async (name, steps, id, beforeId) => {
    await moveWithKeys(name, steps)
    expect(onMove.mock.calls).toEqual([[id, beforeId]])
  })

  it('shows the new order until the move settles', async () => {
    let settleMove = () => {}
    onMove.mockReturnValue(new Promise((resolve) => (settleMove = resolve)))
    await moveWithKeys('A', 1)
    expect(order()).toBe('BACD')
    settleMove()
    // The entries didn't change, as when a move fails.
    await vi.waitFor(() => expect(order()).toBe('ABCD'))
  })

  it('announces each step in Spanish', async () => {
    const said: string[] = []
    const region = document.querySelector('[id^="DndLiveRegion"]')!
    const observer = new MutationObserver(() => said.push(region.textContent ?? ''))
    observer.observe(region, { childList: true, characterData: true, subtree: true })
    await moveWithKeys('A', 1)
    observer.disconnect()
    expect(said.at(0)).toMatch(/^A(:| levantado\.) .*1 de 4/i)
    expect(said).toContain('A: posición 2 de 4.')
    expect(said.at(-1)).toBe('A quedó en la posición 2 de 4.')
  })

  it('reports nothing after Esc or without moving', async () => {
    await moveWithKeys('B', 1, 'Escape')
    await moveWithKeys('B', 0)
    expect(onMove).not.toHaveBeenCalled()
    expect(order()).toBe('ABCD')
  })
})
