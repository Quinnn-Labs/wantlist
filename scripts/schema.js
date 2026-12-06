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
      // A photo: the ID of a public file in the project's storage.
      photo: 'uuid',
    },
    access: { ownerColumn: 'owner_id', select: 'public', insert: 'owner', update: 'owner', delete: 'owner' },
  },

  // "I'll get this." owner_id is the person pledging, so only they can make
  // a pledge or take it back. list_owner is the list's owner, the table's
  // manager column: they may clear pledges on their own list too, which is
  // how a list recovers from someone pledging everything.
  //
  // There is no unique constraint on item_id. The pledger writes list_owner,
  // so a unique slot could be taken by a pledge naming the wrong list owner:
  // one the real owner can neither see nor clear. Instead the app reads only
  // pledges whose list_owner is the list's real owner, oldest first, and the
  // first pledge for an item wins. A pledge with the wrong list_owner is
  // simply never read.
  //
  // Pledges are publicly readable, so visitors can see what is taken. The
  // app hides them from the list's owner, but cannot stop them looking.
  pledges: {
    columns: {
      owner_id: required('uuid'),
      item_id: required('uuid'),
      list_owner: required('uuid'),
    },
    access: {
      ownerColumn: 'owner_id',
      managerColumn: 'list_owner',
      select: 'public',
      insert: 'owner',
      update: 'none',
      delete: 'owner_or_manager',
    },
  },
}

// What a list's owner may upload: photos of the things on their list. Public
// files, so friends see them without signing in. Each user's photos come out
// of the project's own storage, so they are capped per user.
export const storage = {
  endUserUploads: true,
  maxFileBytes: 5 * 1024 * 1024,
  maxUserBytes: 50 * 1024 * 1024,
  contentTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
}
