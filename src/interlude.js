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

// Photos of items: public files, so a friend's browser can show them without
// signing in. Each is uploaded by the list's owner and only they can delete it.
export const photos = {
  async upload(file) {
    const { id } = await interlude.storage.upload(await shrink(file), { public: true })
    return id
  },
  url: (id) => interlude.storage.publicUrl(id),
  remove: (id) => interlude.storage.delete(id),
}

// Phone photos run to several megabytes. A wishlist needs about 1600 pixels,
// so anything larger is redrawn at that size as WebP, which keeps every photo
// well under the project's 5 MB limit. A GIF stays as it is, since redrawing
// would drop its animation, and anything the browser cannot decode is sent
// unchanged for the API to judge.
const MAX_SIDE = 1600

async function shrink(file) {
  if (file.type === 'image/gif') return file
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  if (scale === 1 && file.size < 1024 * 1024) return file
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85))
  if (!blob || blob.type !== 'image/webp') return file
  return new File([blob], file.name.replace(/\.[^.]*$/, '') + '.webp', { type: 'image/webp' })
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
