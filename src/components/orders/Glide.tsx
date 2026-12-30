import { Component, createRef, type ReactNode } from 'react'
import { glideFrom, placesIn, type Places } from '@/lib/glide'
import { canMove } from '@/lib/motion'

interface Props {
  /** When this changes, what is inside with `data-glides` glides to its new
   *  place. Nothing else that moves it does. */
  roomTakenBy: unknown
  className: string
  children: ReactNode
}

/** A class, because only a class can measure the page before React changes it. */
export class Glide extends Component<Props> {
  private readonly root = createRef<HTMLDivElement>()

  override componentDidUpdate(_before: Props, _state: unknown, places: Places | null) {
    const root = this.root.current
    if (places && root) afterTilesAreFitted(() => glideFrom(places, root))
  }

  override getSnapshotBeforeUpdate(before: Props): Places | null {
    const root = this.root.current
    return root && before.roomTakenBy !== this.props.roomTakenBy && canMove(root) ? placesIn(root) : null
  }

  override render() {
    return (
      <div ref={this.root} className={this.props.className}>
        {this.props.children}
      </div>
    )
  }
}

/** They are fitted in an update of their own, right after the one that is ending. */
const afterTilesAreFitted = (then: () => void) => queueMicrotask(then)
