// The app's tables and who may do what to them. scripts/setup.js applies this;
// running it again adds anything missing and leaves the rest alone.
//
// Every row belongs to the end user in owner_id, and the access rules are the
// whole security model: there is no server of our own to check anything.

const required = (type, extra = {}) => ({ type, nullable: false, ...extra })

export const tables = {
  // One per user. The handle is the public address: /ada.
  lists: {
    columns: {
      owner_id: required('uuid', { unique: true }),
      handle: required('text', { unique: true }),
      title: 'text',
      note: 'text',
    },
    access: { ownerColumn: 'owner_id', select: 'public', insert: 'owner', update: 'owner', delete: 'owner' },
  },

  items: {
    columns: {
      owner_id: required('uuid'),
      title: required('text'),
      link: 'text',
      price: 'text',
      note: 'text',
    },
    access: { ownerColumn: 'owner_id', select: 'public', insert: 'owner', update: 'owner', delete: 'owner' },
  },

  // "I'll get this." owner_id is the person claiming, not the list's owner,
  // so only they can take a claim back. item_id is unique: an item is claimed
  // once, and the second person to try gets an error rather than a duplicate.
  // Claims are publicly readable so visitors can see what is taken; the app
  // hides them from the list's owner, but does not (cannot) stop them looking.
  claims: {
    columns: {
      owner_id: required('uuid'),
      item_id: required('uuid', { unique: true }),
      list_owner: required('uuid'),
    },
    access: { ownerColumn: 'owner_id', select: 'public', insert: 'owner', update: 'none', delete: 'owner' },
  },
}
