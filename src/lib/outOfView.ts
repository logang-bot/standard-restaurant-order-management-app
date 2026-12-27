export interface Edges {
  top: number
  bottom: number
}

/** How many rows of a list that scrolls are out of its view. One that is cut
 *  counts when less than half of it shows. */
export function outOfView(rows: Edges[], view: Edges): { above: number; below: number } {
  const middle = ({ top, bottom }: Edges) => (top + bottom) / 2
  return {
    above: rows.filter((row) => middle(row) < view.top).length,
    below: rows.filter((row) => middle(row) > view.bottom).length,
  }
}
