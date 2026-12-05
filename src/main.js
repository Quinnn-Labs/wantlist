import './style.css'
import { interlude, lists, items, claims } from './interlude.js'
import { h, safeUrl, normalizeLink, hostOf, say, busy, flash } from './dom.js'

const app = document.getElementById('app')
const auth = interlude.auth

// ── Routing ─────────────────────────────────────────────────────────────
// Four fixed pages, and everything else is someone's list: /ada.

const pages = {
  '/': home,
  '/signin': signInPage,
  '/edit': editor,
  '/auth/callback': callback,
}

let renderCount = 0

async function render() {
  const run = ++renderCount
  const path = location.pathname.replace(/\/+$/, '') || '/'
  const page = pages[path] ?? (() => publicList(decodeURIComponent(path.slice(1))))
  let view
  try {
    view = await page()
  } catch (err) {
    view = { title: 'Something went wrong', node: h('main', null, h('h1', null, 'This page didn’t load.'), h('p', null, say(err))) }
  }
  // A newer navigation started while this one was loading, or the page redirected.
  if (run !== renderCount || !view) return
  document.title = view.title ? `${view.title} · Wantlist` : 'Wantlist'
  app.replaceChildren(masthead(path), view.node)
  view.after?.()
}

function go(path, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', path)
  window.scrollTo(0, 0)
  render()
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="/"]')
  if (!link || link.target || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
  event.preventDefault()
  go(link.getAttribute('href'))
})
window.addEventListener('popstate', render)

function masthead(path) {
  const user = auth.user
  return h('header', { class: 'mast' },
    h('a', { href: '/', class: 'wordmark' }, 'Wantlist'),
    h('nav', null,
      user
        ? [
            h('a', { href: '/edit' }, 'Your list'),
            h('button', { class: 'link', onClick: signOut }, 'Sign out'),
          ]
        : path !== '/' && path !== '/signin' && h('a', { href: `/signin?next=${encodeURIComponent(path)}` }, 'Sign in'),
    ),
  )
}

async function signOut() {
  await auth.signOut()
  go('/')
}

// ── Home ────────────────────────────────────────────────────────────────

async function home() {
  const user = auth.user
  if (!user) {
    return {
      node: h('main', null,
        h('h1', null, 'Tell people what you’d like.'),
        h('p', { class: 'lede' },
          'Make a list of things you want and share one link. Friends mark what they’re getting, so nobody doubles up, and you never find out who chose what.'),
        sample(),
        signInPanel('/'),
      ),
    }
  }

  const list = await lists.ofOwner(user.id)
  if (list) {
    go('/edit', { replace: true })
    return null
  }
  return { title: 'Start your list', node: h('main', null, newListForm(user)) }
}

// A list as it looks to a friend, so the idea needs no explaining.
function sample() {
  const row = (n, title, price, taken) =>
    h('li', { class: taken ? 'item taken' : 'item' },
      h('span', { class: 'num' }, n),
      h('div', null, h('span', { class: 'title' }, title)),
      h('div', { class: 'side' }, taken ? h('span', { class: 'stamp' }, 'Taken') : h('span', { class: 'price' }, price)),
    )
  return h('figure', { class: 'sample', 'aria-label': 'An example list' },
    h('figcaption', null, 'wantlist / maya'),
    h('ol', { class: 'items' },
      row('01', 'A bread knife that actually cuts bread', '$35'),
      row('02', 'Wool running socks, size 9', '$14', true),
      row('03', 'Anything from the Penguin Modern series', '$5 each'),
      row('04', 'A day at the lido with you', ''),
    ),
  )
}

const reserved = new Set(['edit', 'signin', 'signup', 'auth', 'assets', 'api', 'admin', 'settings', 'about', 'help', 'new', 'wantlist'])

function handleProblem(handle) {
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(handle)) {
    return 'Use 3 to 30 lowercase letters, numbers or dashes, starting and ending with a letter or number.'
  }
  if (reserved.has(handle)) return 'That address is taken.'
  return null
}

function suggestedHandle(user) {
  const base = (user.displayName || user.email?.split('@')[0] || '')
    .toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)
  return base.length >= 3 && !reserved.has(base) ? base : ''
}

function newListForm(user) {
  const error = h('p', { class: 'error', role: 'alert' })
  const form = h('form', { class: 'stack', onSubmit: submit },
    h('h1', null, 'Pick an address for your list.'),
    h('p', { class: 'lede' }, 'This is the link you’ll send people. You can change it later.'),
    field('Address', h('div', { class: 'prefixed' },
      h('span', null, `${location.host}/`),
      h('input', { name: 'handle', required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', value: suggestedHandle(user), maxlength: '30' }),
    )),
    field('What’s it for? (optional)', h('input', { name: 'title', placeholder: 'Birthday, March', maxlength: '80' })),
    error,
    h('div', null, h('button', { class: 'solid' }, 'Make my list')),
  )

  async function submit(event) {
    event.preventDefault()
    const handle = form.handle.value.trim().toLowerCase()
    error.textContent = handleProblem(handle) ?? ''
    if (error.textContent) return
    try {
      await busy(form, () => lists.create({ owner_id: user.id, handle, title: form.title.value.trim() || null }))
      go('/edit')
    } catch (err) {
      error.textContent = err.code === 'row_unique_violation' ? 'Someone already has that address. Try another.' : say(err)
    }
  }
  return form
}

// ── Signing in ──────────────────────────────────────────────────────────

const NEXT = 'wantlist:next'

function signInPage() {
  const next = new URLSearchParams(location.search).get('next') || '/'
  if (auth.user) {
    go(next, { replace: true })
    return null
  }
  return {
    title: 'Sign in',
    node: h('main', null,
      h('h1', null, 'Sign in.'),
      h('p', { class: 'lede' }, 'To make a list, or to claim something on someone else’s.'),
      signInPanel(next),
    ),
  }
}

function signInPanel(next) {
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/'
  const redirectTo = `${location.origin}/auth/callback`
  const viaProvider = (start) => () => {
    sessionStorage.setItem(NEXT, safeNext)
    start({ redirectTo })
  }

  let creating = false
  const error = h('p', { class: 'error', role: 'alert' })
  const submitLabel = h('span', null, 'Sign in')
  const switchLabel = h('span', null, 'New here? Create an account')
  const form = h('form', { class: 'stack', onSubmit: submit },
    field('Email', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })),
    field('Password', h('input', { name: 'password', type: 'password', required: true, minlength: '8', autocomplete: 'current-password' })),
    error,
    h('div', { class: 'row' },
      h('button', { class: 'solid' }, submitLabel),
      h('button', { type: 'button', class: 'link', onClick: toggle }, switchLabel),
    ),
  )

  function toggle() {
    creating = !creating
    submitLabel.textContent = creating ? 'Create account' : 'Sign in'
    switchLabel.textContent = creating ? 'Have an account? Sign in' : 'New here? Create an account'
    form.password.autocomplete = creating ? 'new-password' : 'current-password'
    error.textContent = ''
  }

  async function submit(event) {
    event.preventDefault()
    error.textContent = ''
    const input = { email: form.email.value.trim(), password: form.password.value }
    try {
      await busy(form, () => (creating ? auth.signUp(input) : auth.signIn(input)))
      go(safeNext)
    } catch (err) {
      error.textContent = say(err)
    }
  }

  return h('section', { class: 'signin', 'aria-label': 'Sign in' },
    h('div', { class: 'providers' },
      h('button', { class: 'outline', onClick: viaProvider((o) => auth.signInWithGoogle(o)) }, 'Continue with Google'),
      h('button', { class: 'outline', onClick: viaProvider((o) => auth.signInWithGithub(o)) }, 'Continue with GitHub'),
    ),
    h('p', { class: 'or' }, 'or with email'),
    form,
  )
}

async function callback() {
  const next = sessionStorage.getItem(NEXT) || '/'
  sessionStorage.removeItem(NEXT)
  try {
    const user = await auth.completeSignIn()
    go(user ? next : '/signin', { replace: true })
    return null
  } catch (err) {
    return {
      title: 'Sign in',
      node: h('main', null,
        h('h1', null, 'That sign-in didn’t go through.'),
        h('p', null, say(err), ' ', h('a', { href: '/signin' }, 'Try again'), '.'),
      ),
    }
  }
}

// ── Editing your own list ───────────────────────────────────────────────

async function editor() {
  const user = auth.user
  if (!user) {
    go('/signin?next=/edit', { replace: true })
    return null
  }
  const list = await lists.ofOwner(user.id)
  if (!list) {
    go('/', { replace: true })
    return null
  }
  const rows = await items.of(user.id)
  const address = `${location.origin}/${list.handle}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      flash('Link copied.')
    } catch {
      flash(address)
    }
  }

  return {
    title: 'Your list',
    node: h('main', null,
      h('p', { class: 'kicker' }, 'Your list'),
      h('h1', null, list.title || 'Things I’d like'),
      h('div', { class: 'share' },
        h('span', { class: 'address' }, address.replace(/^https?:\/\//, '')),
        h('button', { class: 'link', onClick: copy }, 'Copy link'),
        h('a', { href: `/${list.handle}` }, 'See it as a friend would'),
      ),
      itemForm({ heading: 'Add something', submitLabel: 'Add to list', save: (row) => items.add({ ...row, owner_id: user.id }) }),
      rows.length
        ? h('ol', { class: 'items editing' }, rows.map((item, i) => editableItem(item, i)))
        : h('p', { class: 'empty' }, 'Nothing on it yet. Add the first thing above.'),
      listDetails(list),
    ),
    after: () => document.querySelector('form.item-form input[name=title]')?.focus(),
  }
}

// One form for adding and editing an item.
function itemForm({ heading, submitLabel, item, save, cancel }) {
  const error = h('p', { class: 'error', role: 'alert' })
  const form = h('form', { class: 'item-form', onSubmit: submit },
    heading && h('h2', null, heading),
    field('What is it?', h('input', { name: 'title', required: true, maxlength: '140', value: item?.title ?? '' })),
    h('div', { class: 'pair' },
      field('Link (optional)', h('input', { name: 'link', inputmode: 'url', placeholder: 'shop.com/thing', value: item?.link ?? '' })),
      field('Price (optional)', h('input', { name: 'price', maxlength: '24', placeholder: '$20', value: item?.price ?? '' })),
    ),
    field('Note (optional)', h('input', { name: 'note', maxlength: '280', placeholder: 'Size, colour, anything that helps', value: item?.note ?? '' })),
    error,
    h('div', { class: 'row' },
      h('button', { class: 'solid' }, submitLabel),
      cancel && h('button', { type: 'button', class: 'link', onClick: cancel }, 'Cancel'),
    ),
  )

  async function submit(event) {
    event.preventDefault()
    const rawLink = form.link.value.trim()
    const link = normalizeLink(rawLink)
    if (rawLink && !link) {
      error.textContent = 'That link doesn’t look like a web address.'
      return
    }
    const row = {
      title: form.title.value.trim(),
      link,
      price: form.price.value.trim() || null,
      note: form.note.value.trim() || null,
    }
    try {
      await busy(form, () => save(row))
      await render()
    } catch (err) {
      error.textContent = say(err)
    }
  }
  return form
}

function editableItem(item, index) {
  const li = h('li', { class: 'item' },
    ...itemCells(item, index),
    h('div', { class: 'actions' },
      item.price && h('span', { class: 'price' }, item.price),
      h('button', { class: 'link', onClick: edit }, 'Edit'),
      h('button', { class: 'link', onClick: remove }, 'Remove'),
    ),
  )

  function edit() {
    li.replaceChildren(itemForm({
      submitLabel: 'Save',
      item,
      save: (row) => items.update(item.id, row),
      cancel: render,
    }))
    li.querySelector('input').focus()
  }

  async function remove(event) {
    event.target.disabled = true
    try {
      await items.remove(item.id)
      flash(`Removed “${item.title}”.`)
      await render()
    } catch (err) {
      event.target.disabled = false
      flash(say(err))
    }
  }
  return li
}

function listDetails(list) {
  const error = h('p', { class: 'error', role: 'alert' })
  const form = h('form', { class: 'stack', onSubmit: submit },
    field('Title', h('input', { name: 'title', maxlength: '80', placeholder: 'Things I’d like', value: list.title ?? '' })),
    field('A line for your friends (optional)', h('textarea', { name: 'note', rows: '2', maxlength: '400' }, list.note ?? '')),
    field('Address', h('div', { class: 'prefixed' },
      h('span', null, `${location.host}/`),
      h('input', { name: 'handle', required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '30', value: list.handle }),
    )),
    h('p', { class: 'hint' }, 'If you change the address, links you’ve already sent stop working.'),
    error,
    h('div', null, h('button', { class: 'solid' }, 'Save details')),
  )

  async function submit(event) {
    event.preventDefault()
    const handle = form.handle.value.trim().toLowerCase()
    error.textContent = handle === list.handle ? '' : handleProblem(handle) ?? ''
    if (error.textContent) return
    try {
      await busy(form, () => lists.update(list.id, {
        handle,
        title: form.title.value.trim() || null,
        note: form.note.value.trim() || null,
      }))
      flash('Saved.')
      await render()
    } catch (err) {
      error.textContent = err.code === 'row_unique_violation' ? 'Someone already has that address. Try another.' : say(err)
    }
  }

  return h('details', { class: 'details' }, h('summary', null, 'List details'), form)
}

// ── Someone's list ──────────────────────────────────────────────────────

async function publicList(handle) {
  const list = await lists.byHandle(handle.toLowerCase())
  if (!list) {
    return {
      title: 'Not found',
      node: h('main', null,
        h('h1', null, 'There’s no list here.'),
        h('p', null, 'Check the link you were sent, or ', h('a', { href: '/' }, 'make your own list'), '.'),
      ),
    }
  }

  const user = auth.user
  const mine = user?.id === list.owner_id
  // The owner never loads the claims, so the surprise survives.
  const [rows, taken] = await Promise.all([items.of(list.owner_id), mine ? [] : claims.on(list.owner_id)])
  const claimOf = new Map(taken.map((c) => [c.item_id, c]))

  async function claim(item, button) {
    if (!user) {
      go(`/signin?next=${encodeURIComponent(`/${list.handle}`)}`)
      return
    }
    button.disabled = true
    try {
      await claims.make({ owner_id: user.id, item_id: item.id, list_owner: list.owner_id })
      flash('Marked as yours. Nobody else sees your name on it.')
    } catch (err) {
      flash(err.code === 'row_unique_violation' ? 'Someone got there first.' : say(err))
    }
    await render()
  }

  async function unclaim(found, button) {
    button.disabled = true
    try {
      await claims.undo(found.id)
      flash('Unmarked. Someone else can get it now.')
    } catch (err) {
      flash(say(err))
    }
    await render()
  }

  function side(item) {
    if (mine) return item.price && h('div', { class: 'side' }, h('span', { class: 'price' }, item.price))
    const found = claimOf.get(item.id)
    if (found && found.owner_id === user?.id) {
      return h('div', { class: 'side' },
        h('span', { class: 'yours' }, 'You’re getting this'),
        h('button', { class: 'link', onClick: (e) => unclaim(found, e.target) }, 'Undo'),
      )
    }
    if (found) return h('div', { class: 'side' }, h('span', { class: 'stamp' }, 'Taken'))
    return h('div', { class: 'side' },
      item.price && h('span', { class: 'price' }, item.price),
      h('button', { class: 'outline small', onClick: (e) => claim(item, e.target) }, 'I’ll get this'),
    )
  }

  const title = list.title || `${list.handle}’s list`
  return {
    title,
    node: h('main', null,
      mine && h('p', { class: 'notice' },
        'This is what your friends see, minus who’s getting what. ',
        h('a', { href: '/edit' }, 'Edit your list'), '.'),
      h('p', { class: 'kicker' }, `wantlist / ${list.handle}`),
      h('h1', null, title),
      list.note && h('p', { class: 'lede' }, list.note),
      rows.length
        ? h('ol', { class: 'items' }, rows.map((item, i) =>
            h('li', { class: !mine && claimOf.has(item.id) && claimOf.get(item.id).owner_id !== user?.id ? 'item taken' : 'item' },
              ...itemCells(item, i),
              side(item),
            )))
        : h('p', { class: 'empty' }, 'Nothing on this list yet.'),
      !mine && !user && rows.length > 0 && h('p', { class: 'hint' }, 'You’ll be asked to sign in when you claim something, so you can undo it later.'),
    ),
  }
}

// The number, title, shop and note of an item, shared by every list view.
function itemCells(item, index) {
  const link = safeUrl(item.link ?? '')
  return [
    h('span', { class: 'num' }, String(index + 1).padStart(2, '0')),
    h('div', null,
      link
        ? h('a', { class: 'title', href: link, target: '_blank', rel: 'noopener noreferrer' }, item.title)
        : h('span', { class: 'title' }, item.title),
      link && h('span', { class: 'shop' }, hostOf(link)),
      item.note && h('p', { class: 'note' }, item.note),
    ),
  ]
}

function field(label, control) {
  return h('label', { class: 'field' }, h('span', null, label), control)
}

// ── Start ───────────────────────────────────────────────────────────────

await auth.ready
auth.onChange(() => {
  // Another tab signed in or out. The callback page handles its own change.
  if (location.pathname !== '/auth/callback') render()
})
render()
