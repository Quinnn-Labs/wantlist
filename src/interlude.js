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

export const claims = {
  on: (listOwner) => interlude.table('claims').list({ filters: [eq('list_owner', listOwner)], limit: 500 }),
  make: (row) => interlude.table('claims').insert(row),
  undo: (id) => interlude.table('claims').delete(id),
}
