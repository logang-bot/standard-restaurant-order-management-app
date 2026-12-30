import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installPressOrigin } from '@/lib/pressOrigin'
import { putPlaces, stopWatchingMotions, watchMotions, type Motion } from '@/test/motions'
import { Button } from './button'
import { Dialog, DialogContent, DialogTitle } from './dialog'

type Name = 'Mesa' | 'PIN'

/** *Abrir* opens the dialog *Mesa*, and *Seguir* in it opens *PIN* in its place. */
function Page() {
  const [open, setOpen] = useState<Name>()
  const close = () => setOpen(undefined)
  return (
    <>
      <Button onClick={() => setOpen('Mesa')}>Abrir</Button>
      {open === 'Mesa' && (
        <Window name="Mesa" onClose={close}>
          <Button onClick={() => setOpen('PIN')}>Seguir</Button>
        </Window>
      )}
      {open === 'PIN' && <Window name="PIN" onClose={close} />}
    </>
  )
}

function Window({ name, onClose, children }: { name: Name; onClose: () => void; children?: React.ReactNode }) {
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle id="title">{name}</DialogTitle>
        <div data-testid="scrolls">{children}</div>
      </DialogContent>
    </Dialog>
  )
}

let motions: Motion[]
let uninstall = () => {}
beforeEach(() => {
  motions = watchMotions()
  uninstall = installPressOrigin()
  // The dialog is in the middle of a window of 1000 by 800.
  putPlaces((element) => {
    if (element.matches('[data-slot="dialog-content"]')) return new DOMRect(300, 200, 400, 400)
    if (element.textContent === 'Abrir') return new DOMRect(100, 50, 80, 40)
  })
})
afterEach(() => {
  uninstall()
  stopWatchingMotions()
})

const press = (name: string) => {
  const button = screen.getByRole('button', { name, hidden: true })
  fireEvent.pointerDown(button)
  fireEvent.click(button)
}
const closeIt = async () => {
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  await act(async () => {})
}
const of = (slot: string) => motions.filter(({ element }) => element.dataset.slot === slot)
const zooms = () => of('dialog-content')
const leaving = (slot = 'dialog-content') => document.querySelectorAll<HTMLElement>(`[data-leaving][data-slot="${slot}"]`)
/** From the middle of the dialog to that of *Abrir*, and to its size. */
const AT_ITS_BUTTON = 'translate(-360px, -330px) scale(0.2, 0.1)'

describe('a dialog that opens', () => {
  it('grows out of the button that was pressed', () => {
    render(<Page />)
    press('Abrir')
    expect(zooms()).toHaveLength(1)
    const [{ element, keyframes, options }] = zooms() as [Motion]
    expect(element).toBe(screen.getByRole('dialog'))
    expect(keyframes[0]).toEqual({ transform: AT_ITS_BUTTON, opacity: 0 })
    expect(keyframes.at(-1)).toEqual({ transform: 'none', opacity: 1 })
    expect(options.duration).toBe(360)
  })

  it('grows from the middle when nobody pressed a button', () => {
    render(<Window name="Mesa" onClose={() => {}} />)
    expect(zooms()[0]!.keyframes[0]).toEqual({ transform: 'scale(0.86)', opacity: 0 })
  })

  it('is not animated again when it changes', () => {
    const { rerender } = render(<Window name="Mesa" onClose={() => {}} />)
    rerender(<Window name="PIN" onClose={() => {}} />)
    expect(zooms()).toHaveLength(1)
  })
})

describe('a dialog that closes', () => {
  it('is gone at once, and a copy of it goes back into the button', async () => {
    render(<Page />)
    press('Abrir')
    await closeIt()
    expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
    expect(leaving()).toHaveLength(1)
    const { element, keyframes, options } = zooms().at(-1)!
    expect(element).toBe(leaving()[0])
    expect(keyframes[0]).toEqual({ transform: 'none', opacity: 1 })
    expect(keyframes.at(-1)).toEqual({ transform: AT_ITS_BUTTON, opacity: 0 })
    expect(options).toMatchObject({ duration: 240, fill: 'forwards' })
  })

  it('leaves a copy that nobody can use or hear, and that goes away', async () => {
    render(<Page />)
    press('Abrir')
    await closeIt()
    const [copy] = leaving() as unknown as [HTMLElement]
    expect(copy).toHaveTextContent('Mesa')
    expect(copy).toHaveAttribute('inert')
    expect(copy).toHaveAttribute('aria-hidden', 'true')
    expect(copy).not.toHaveAttribute('role')
    expect(copy.style.pointerEvents).toBe('none')
    expect(copy.querySelector('[id]')).toBeNull()
    zooms().at(-1)!.onfinish!()
    expect(leaving()).toHaveLength(0)
  })

  it('takes its backdrop with it, little by little', async () => {
    render(<Page />)
    press('Abrir')
    await closeIt()
    expect(leaving('dialog-overlay')).toHaveLength(1)
    const { keyframes, onfinish } = of('dialog-overlay').at(-1)!
    expect(keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }])
    onfinish!()
    expect(leaving('dialog-overlay')).toHaveLength(0)
  })

  it('goes back to where its button is now', async () => {
    render(<Page />)
    press('Abrir')
    putPlaces((element) =>
      element.textContent === 'Abrir' ? new DOMRect(460, 380, 80, 40) : new DOMRect(300, 200, 400, 400),
    )
    await closeIt()
    expect(zooms().at(-1)!.keyframes.at(-1)!.transform).toBe('translate(0px, 0px) scale(0.2, 0.1)')
  })

  it('keeps what was scrolled where it was', async () => {
    render(<Page />)
    press('Abrir')
    screen.getByTestId('scrolls').scrollTop = 120
    await closeIt()
    expect(screen.getByTestId('scrolls').closest('[data-leaving]')).not.toBeNull()
    expect(screen.getByTestId('scrolls').scrollTop).toBe(120)
  })
})

describe('a dialog that opens in the place of another', () => {
  it('is not covered by the one that leaves, whose backdrop still fades', async () => {
    render(<Page />)
    press('Abrir')
    press('Seguir')
    await act(async () => {})
    expect(screen.getByRole('dialog')).toHaveTextContent('PIN')
    expect(leaving()).toHaveLength(0)
    expect(leaving('dialog-overlay')).toHaveLength(1)
  })

  it('takes away one that was still leaving', async () => {
    render(<Page />)
    press('Abrir')
    await closeIt()
    expect(leaving()).toHaveLength(1)
    press('Abrir')
    expect(leaving()).toHaveLength(0)
  })
})

describe('without motion', () => {
  it('is in its place at once, and gone at once', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(<Page />)
    press('Abrir')
    await closeIt()
    expect(motions).toEqual([])
    expect(document.querySelector('[data-leaving]')).toBeNull()
  })
})

it('leaves nothing behind when React mounts it twice, in development', async () => {
  render(<StrictMode><Page /></StrictMode>)
  press('Abrir')
  await act(async () => {})
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(document.querySelector('[data-leaving]')).toBeNull()
})
