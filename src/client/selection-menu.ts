/** Pure selection-menu composition rules shared by the overlay and tests. */

export type SelectionMenuItem = 'append' | 'new' | 'main'

/** Height of one menu row (matches the native compact menu geometry). */
export const SELECTION_ROW_HEIGHT = 28
/** Vertical menu padding. */
export const SELECTION_MENU_PADDING = 4

/** Menu items for one rendered assistant selection: embedded side chats cannot cite to the main conversation. */
export function selectionMenuItems(input: { hasActiveSideAsk: boolean; embedded: boolean }): SelectionMenuItem[] {
  const items: SelectionMenuItem[] = []
  if (input.hasActiveSideAsk) items.push('append')
  items.push('new')
  if (!input.embedded) items.push('main')
  return items
}

/** Exact menu height for the visible item count. */
export function selectionMenuHeight(itemCount: number): number {
  return SELECTION_MENU_PADDING * 2 + SELECTION_ROW_HEIGHT * itemCount
}
