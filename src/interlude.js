import { createClient } from 'interlude-sdk'

// The only Interlude client in the app. The publishable key is public by
// design: what a visitor can do is decided by the tables' access rules
// (scripts/schema.js), not by anything in this bundle.
export const interlude = createClient({
  projectId: import.meta.env.VITE_INTERLUDE_PROJECT_ID,
  publishableKey: import.meta.env.VITE_INTERLUDE_PUBLISHABLE_KEY,
  baseUrl: import.meta.env.VITE_INTERLUDE_BASE_URL || undefined,
})

const eq = (column, value) => ({ column, op: 'eq', value })

export const lists = {
  async ofOwner(ownerId) {
    const [list] = await interlude.table('lists').list({ filters: [eq('owner_id', ownerId)], limit: 1 })
    return list ?? null
  },
  async byHandle(handle) {
    const [list] = await interlude.table('lists').list({ filters: [eq('handle', handle)], limit: 1 })
    return list ?? null
  },
  create: (row) => interlude.table('lists').insert(row),
  update: (id, row) => interlude.table('lists').update(id, row),
}

export const items = {
  of: (ownerId) => interlude.table('items').list({ filters: [eq('owner_id', ownerId)], orderBy: 'created_at', order: 'ASC', limit: 500 }),
  add: (row) => interlude.table('items').insert(row),
  update: (id, row) => interlude.table('items').update(id, row),
  remove: (id) => interlude.table('items').delete(id),
}

// Pledges on one list, oldest first. Only those naming the list's real owner
// are read, so a pledge made against the wrong list_owner never counts.
function pledgesOn(listOwner, extra = []) {
  return interlude.table('pledges').list({
    filters: [eq('list_owner', listOwner), ...extra],
    orderBy: 'created_at',
    order: 'ASC',
    limit: 1000,
  })
}

export const pledges = {
  // Which pledge holds each item: the first one made.
  async heldOn(listOwner) {
    const held = new Map()
    for (const pledge of await pledgesOn(listOwner)) {
      if (!held.has(pledge.item_id)) held.set(pledge.item_id, pledge)
    }
    return held
  },

  // Makes a pledge, then checks it was first. Two people pledging the same
  // item at once both succeed in writing; the later one is withdrawn here, so
  // it never shows. Returns whether this pledge holds the item.
  async make(user, item, listOwner) {
    const mine = await interlude.table('pledges').insert({ owner_id: user.id, item_id: item.id, list_owner: listOwner })
    const [first] = await pledgesOn(listOwner, [eq('item_id', item.id)])
    if (first?.id === mine.id) return true
    await interlude.table('pledges').delete(mine.id)
    return false
  },

  undo: (id) => interlude.table('pledges').delete(id),

  // The list's owner clearing pledges on their own list: every one, or one
  // item's. Allowed by the owner_or_manager delete rule.
  async clear(listOwner, itemId) {
    const rows = await pledgesOn(listOwner, itemId ? [eq('item_id', itemId)] : [])
    await Promise.all(rows.map((p) => interlude.table('pledges').delete(p.id)))
    return rows.length
  },
}
