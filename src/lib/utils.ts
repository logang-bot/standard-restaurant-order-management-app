import { createCn } from 'cn/config'

/** Joins classes, and the last one wins where two set the same. The sizes of
 *  ours (src/styles/tokens.css) have to be here: it would take them for colours,
 *  and drop them when the colour of the text follows. */
export const cn = createCn({
  extend: { classGroups: { 'font-size': [{ text: ['note', 'dialog', 'section', 'brand', 'page'] }] } },
})
