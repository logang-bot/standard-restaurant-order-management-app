import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom has no layout, so it can't scroll or watch sizes.
Element.prototype.scrollIntoView = () => {}
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Nor does it keep the focus out of what is inert, as browsers do.
const focus = HTMLElement.prototype.focus
HTMLElement.prototype.focus = function (this: HTMLElement, options) {
  if (!this.closest('[inert]')) focus.call(this, options)
}

afterEach(() => {
  cleanup()
})
