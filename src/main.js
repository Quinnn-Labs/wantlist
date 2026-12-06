import '@fontsource-variable/fraunces/full.css'
import '@fontsource-variable/fraunces/full-italic.css'
import '@fontsource-variable/bricolage-grotesque/standard.css'
import './style.css'
import { interlude, lists, items, pledges, photos } from './interlude.js'
import { h, icon, safeUrl, normalizeLink, hostOf, say, busy, flash } from './dom.js'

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
    view = {
      title: 'Something went wrong',
      node: h('main', { class: 'narrow' },
        h('h1', { class: 'display' }, 'This page didn’t load.'),
        h('p', { class: 'lede' }, say(err))),
    }
  }
  // A newer navigation started while this one was loading, or the page redirected.
  if (run !== renderCount || !view) return
  document.title = view.title ? `${view.title} · Wantlist` : 'Wantlist'
  document.body.dataset.page = view.page ?? 'plain'
  app.replaceChildren(masthead(path), view.node, footer())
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
    h('a', { href: '/', class: 'wordmark', 'aria-label': 'Wantlist home' }, icon('tag'), h('span', null, 'Wantlist')),
    h('nav', null,
      user
        ? [
            h('a', { href: '/edit', class: 'chip' }, 'Your list'),
            h('button', { class: 'chip ghost', onClick: signOut }, 'Sign out'),
          ]
        : path !== '/' && path !== '/signin' && h('a', { href: `/signin?next=${encodeURIComponent(path)}`, class: 'chip' }, 'Sign in'),
    ),
  )
}

function footer() {
  return h('footer', { class: 'foot' },
    h('span', null, 'Wantlist'),
    h('span', null, 'Drop hints. Keep the surprise.'))
}

async function signOut() {
  await auth.signOut()
  go('/')
}

// ── Pieces shared by every page ─────────────────────────────────────────

// Tags cycle through the palette by position, so a list reads as a bundle of
// different papers rather than a column of identical cards.
const papers = ['marigold', 'sky', 'blush', 'mint', 'lilac', 'peach']
const paperFor = (index) => papers[index % papers.length]

// One gift tag: punched hole and string, number, what it is, where from,
// price, note, and whatever goes at its foot (a button or a link).
function tag(item, index, { state, actions } = {}) {
  const link = safeUrl(item.link ?? '')
  return h('article', { class: `tag paper-${paperFor(index)} ${state ?? ''}` },
    h('span', { class: 'hole', 'aria-hidden': 'true' }),
    h('div', { class: 'tag-body' },
      h('div', { class: 'tag-top' },
        h('span', { class: 'no' }, `No. ${String(index + 1).padStart(2, '0')}`),
        item.price && h('span', { class: 'price' }, item.price)),
      item.photo && h('img', { class: 'tag-photo', src: photos.url(item.photo), alt: '', loading: 'lazy', decoding: 'async' }),
      link
        ? h('a', { class: 'tag-title', href: link, target: '_blank', rel: 'noopener noreferrer' }, item.title, icon('arrow'))
        : h('h3', { class: 'tag-title' }, item.title),
      link && h('span', { class: 'shop' }, hostOf(link)),
      item.note && h('p', { class: 'note' }, item.note),
      actions && h('div', { class: 'tag-foot' }, actions)),
    state === 'taken' && h('span', { class: 'stamp', role: 'img', 'aria-label': 'Someone is getting this' }, 'Taken'),
    state === 'mine' && h('span', { class: 'stamp stamp-mine', role: 'img', 'aria-label': 'You’re getting this' }, 'Yours'),
  )
}

function field(label, control, hint) {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    control,
    hint && h('span', { class: 'field-hint' }, hint))
}

function addressInput(value) {
  return h('div', { class: 'address-input' },
    h('span', null, `${location.host}/`),
    h('input', { name: 'handle', required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '30', value }))
}

// ── Home ────────────────────────────────────────────────────────────────

async function home() {
  const user = auth.user
  if (!user) {
    return {
      page: 'home',
      node: h('main', null,
        h('section', { class: 'hero' },
          h('div', { class: 'hero-copy' },
            h('p', { class: 'kicker' }, 'A wishlist with manners'),
            h('h1', { class: 'display' }, 'Drop hints.', h('br'), h('span', { class: 'marker' }, 'Keep the surprise.')),
            h('p', { class: 'lede' },
              'Put the things you’d love on one list and send a single link. Friends quietly call dibs so nobody buys the same thing twice, and you never find out who picked what.'),
            h('a', { href: '#start', class: 'btn', onClick: toStart }, 'Start your list')),
          sampleStack()),
        h('section', { class: 'steps', 'aria-label': 'How it works' },
          step('1', 'Make a list', 'Add anything with a link, a price or just a note. Bread knife, concert tickets, a day out.'),
          step('2', 'Send one link', 'wantlist / your-name. Nobody needs an account to look.'),
          step('3', 'Friends call dibs', 'They mark what they’re getting. You see your list, never the spoilers.')),
        h('section', { id: 'start', class: 'start' },
          h('div', null,
            h('h2', { class: 'display small' }, 'Start yours.'),
            h('p', { class: 'lede' }, 'Free, no app, and it takes about a minute. Your friends won’t need an account to look, only to call dibs.')),
          signInPanel('/'))),
    }
  }

  const list = await lists.ofOwner(user.id)
  if (list) {
    go('/edit', { replace: true })
    return null
  }
  return { title: 'Start your list', node: h('main', { class: 'narrow' }, newListForm(user)) }
}

// The hero button scrolls to the sign-in card; without this, the router
// would treat "#start" as a page.
function toStart(event) {
  event.preventDefault()
  document.getElementById('start')?.scrollIntoView({ behavior: 'smooth' })
}

function step(n, title, text) {
  return h('div', { class: 'step' },
    h('span', { class: 'step-n' }, n),
    h('h3', null, title),
    h('p', null, text))
}

// Three tags fanned out, as a list looks to a friend.
function sampleStack() {
  const sample = [
    { title: 'A bread knife that actually cuts bread', price: '$35', link: 'https://example.com/knife' },
    { title: 'Wool running socks, size 9', price: '$14' },
    { title: 'A day at the lido with you', note: 'Bring snacks.' },
  ]
  return h('div', { class: 'stack', 'aria-hidden': 'true' },
    tag(sample[0], 0),
    tag(sample[1], 1, { state: 'taken' }),
    tag(sample[2], 2))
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
  const form = h('form', { class: 'card stack-form', onSubmit: submit },
    h('p', { class: 'kicker' }, 'One last thing'),
    h('h1', { class: 'display' }, 'Pick your address.'),
    h('p', { class: 'lede' }, 'This is the link you’ll send people. You can change it later.'),
    field('Address', addressInput(suggestedHandle(user))),
    field('What’s it for?', h('input', { name: 'title', placeholder: 'Birthday in March', maxlength: '80' }), 'Optional. It becomes the list’s title.'),
    error,
    h('div', null, h('button', { class: 'btn' }, 'Make my list')),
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
    node: h('main', { class: 'narrow' },
      h('p', { class: 'kicker' }, 'Hello'),
      h('h1', { class: 'display' }, 'Sign in to call dibs.'),
      h('p', { class: 'lede' }, 'Or to make a list of your own. It takes a few seconds.'),
      signInPanel(next)),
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
  const form = h('form', { class: 'stack-form', onSubmit: submit },
    field('Email', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })),
    field('Password', h('input', { name: 'password', type: 'password', required: true, minlength: '8', autocomplete: 'current-password' })),
    error,
    h('div', { class: 'row' },
      h('button', { class: 'btn' }, submitLabel),
      h('button', { type: 'button', class: 'link', onClick: toggle }, switchLabel)),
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

  return h('section', { class: 'card signin', 'aria-label': 'Sign in' },
    h('div', { class: 'providers' },
      h('button', { class: 'btn light', onClick: viaProvider((o) => auth.signInWithGoogle(o)) }, icon('google'), 'Continue with Google'),
      h('button', { class: 'btn light', onClick: viaProvider((o) => auth.signInWithGithub(o)) }, icon('github'), 'Continue with GitHub')),
    h('p', { class: 'or' }, h('span', null, 'or with email')),
    form)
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
      node: h('main', { class: 'narrow' },
        h('h1', { class: 'display' }, 'That sign-in didn’t go through.'),
        h('p', { class: 'lede' }, say(err), ' ', h('a', { href: '/signin' }, 'Try again'), '.')),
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
      flash('Link copied. Go drop some hints.')
    } catch {
      flash(address)
    }
  }

  return {
    title: 'Your list',
    page: 'editor',
    node: h('main', null,
      h('header', { class: 'list-head' },
        h('p', { class: 'kicker' }, 'Your wantlist'),
        h('h1', { class: 'display' }, list.title || 'Things I’d love'),
        h('div', { class: 'ticket' },
          h('span', { class: 'ticket-label' }, 'Your link'),
          h('span', { class: 'ticket-address' }, address.replace(/^https?:\/\//, '')),
          h('div', { class: 'ticket-actions' },
            h('button', { class: 'btn small', onClick: copy }, 'Copy link'),
            h('a', { href: `/${list.handle}`, class: 'btn small light' }, 'Preview')))),
      h('div', { class: 'editor' },
        h('aside', { class: 'editor-side' },
          itemForm({ heading: 'Add a hint', submitLabel: 'Add to list', save: (row) => items.add({ ...row, owner_id: user.id }) })),
        h('section', { class: 'editor-main', 'aria-label': 'Your items' },
          rows.length
            ? h('div', { class: 'tags' }, rows.map((item, i) => editableTag(item, i, user)))
            : h('div', { class: 'empty' },
                h('p', { class: 'display small' }, 'Nothing here yet.'),
                h('p', null, 'Add the first thing you’d love. A link helps people find exactly the right one.')))),
      listDetails(list, user),
    ),
    after: () => document.querySelector('.editor-side input[name=title]')?.focus(),
  }
}

// One form for adding and editing an item.
function itemForm({ heading, submitLabel, item, save, cancel }) {
  const error = h('p', { class: 'error', role: 'alert' })
  const photo = photoField(item?.photo)
  const form = h('form', { class: `card item-form${heading ? '' : ' inline'}`, onSubmit: submit },
    heading && h('h2', { class: 'card-title' }, heading),
    field('What is it?', h('input', { name: 'title', required: true, maxlength: '140', placeholder: 'A good umbrella', value: item?.title ?? '' })),
    field('Link', h('input', { name: 'link', inputmode: 'url', placeholder: 'shop.com/thing', value: item?.link ?? '' })),
    h('div', { class: 'pair' },
      field('Price', h('input', { name: 'price', maxlength: '24', placeholder: '$20', value: item?.price ?? '' })),
      field('Note', h('input', { name: 'note', maxlength: '280', placeholder: 'Size, colour…', value: item?.note ?? '' }))),
    photo.node,
    error,
    h('div', { class: 'row' },
      h('button', { class: 'btn' }, submitLabel),
      cancel && h('button', { type: 'button', class: 'link', onClick: cancel }, 'Cancel')),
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
    let uploaded = null
    try {
      await busy(form, async () => {
        // The photo goes first, so the item is saved pointing at a file
        // that exists.
        if (photo.file()) uploaded = row.photo = await photos.upload(photo.file())
        else if (photo.removed()) row.photo = null
        await save(row)
      })
    } catch (err) {
      if (uploaded) photos.remove(uploaded).catch(() => {})
      error.textContent = say(err)
      return
    }
    // The old photo is no longer on any item.
    if (item?.photo && row.photo !== undefined && row.photo !== item.photo) {
      photos.remove(item.photo).catch(() => {})
    }
    await render()
  }
  return form
}

// Choosing a photo for an item: a preview, a button to pick or change it,
// and a way to take it off. Nothing uploads until the form is saved.
function photoField(current) {
  let file = null
  let removed = false
  const input = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', class: 'visually-hidden', onChange: pick })
  const preview = h('div', { class: 'photo-preview' })
  const pickLabel = h('span', null)
  const removeButton = h('button', { type: 'button', class: 'link danger', onClick: clear }, 'Remove photo')
  const node = h('div', { class: 'field' },
    h('span', { class: 'field-label' }, 'Photo'),
    h('div', { class: 'photo-field' },
      preview,
      h('div', { class: 'photo-actions' },
        h('label', { class: 'btn small light' }, input, pickLabel),
        removeButton)),
    h('span', { class: 'field-hint' }, 'Optional. Friends see it, signed in or not.'))

  function show(src) {
    const old = preview.querySelector('img')?.src
    if (old?.startsWith('blob:')) URL.revokeObjectURL(old)
    preview.replaceChildren(src ? h('img', { src, alt: '' }) : h('span', { class: 'photo-empty', 'aria-hidden': 'true' }, icon('tag')))
    pickLabel.textContent = src ? 'Change photo' : 'Add a photo'
    removeButton.hidden = !src
  }

  function pick() {
    const chosen = input.files?.[0]
    if (!chosen) return
    file = chosen
    removed = false
    show(URL.createObjectURL(chosen))
  }

  function clear() {
    file = null
    removed = Boolean(current)
    input.value = ''
    show(null)
  }

  show(current ? photos.url(current) : null)
  return { node, file: () => file, removed: () => removed }
}

function editableTag(item, index, user) {
  const slot = h('div', { class: 'tag-slot' })

  function show() {
    slot.replaceChildren(tag(item, index, {
      actions: h('div', { class: 'tag-actions' },
        h('button', { class: 'link', onClick: edit }, 'Edit'),
        h('button', { class: 'link danger', onClick: remove }, 'Remove')),
    }))
  }

  function edit() {
    slot.replaceChildren(itemForm({ submitLabel: 'Save', item, save: (row) => items.update(item.id, row), cancel: show }))
    slot.querySelector('input').focus()
  }

  async function remove(event) {
    event.target.disabled = true
    try {
      await items.remove(item.id)
      // Any pledge on it goes too, so none lingers against a gone item, and
      // its photo, which nothing else shows.
      await pledges.clear(user.id, item.id)
      if (item.photo) await photos.remove(item.photo).catch(() => {})
      flash(`Removed “${item.title}”.`)
      await render()
    } catch (err) {
      event.target.disabled = false
      flash(say(err))
    }
  }

  show()
  return slot
}

function listDetails(list, user) {
  const error = h('p', { class: 'error', role: 'alert' })
  const form = h('form', { class: 'stack-form', onSubmit: submit },
    field('Title', h('input', { name: 'title', maxlength: '80', placeholder: 'Things I’d love', value: list.title ?? '' })),
    field('A line for your friends', h('textarea', { name: 'note', rows: '2', maxlength: '400', placeholder: 'No pressure. Cake also works.' }, list.note ?? '')),
    field('Address', addressInput(list.handle), 'Change it and links you’ve already sent stop working.'),
    error,
    h('div', null, h('button', { class: 'btn' }, 'Save details')),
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

  return h('section', { class: 'settings' },
    h('details', { class: 'card' }, h('summary', null, 'List details'), form),
    h('details', { class: 'card' }, h('summary', null, 'Reset who’s getting what'), resetClaims(user)))
}

// The list owner's way out when someone has called dibs on everything, or a
// plan fell through: clear every pledge without seeing any of them.
function resetClaims(user) {
  let armed = false
  const button = h('button', { class: 'btn danger', onClick: click }, 'Clear every claim')

  async function click() {
    if (!armed) {
      armed = true
      button.textContent = 'Yes, clear them all'
      return
    }
    button.disabled = true
    try {
      await pledges.clear(user.id)
      flash('Every claim is cleared.')
      await render()
    } catch (err) {
      button.disabled = false
      flash(say(err))
    }
  }

  return h('div', { class: 'reset' },
    h('p', null, 'If something’s gone wrong, like one person claiming everything, clear every claim on your list. You won’t see who had what, and friends can claim again afterwards.'),
    button)
}

// ── Someone's list ──────────────────────────────────────────────────────

async function publicList(handle) {
  const list = await lists.byHandle(handle.toLowerCase())
  if (!list) {
    return {
      title: 'Not found',
      node: h('main', { class: 'narrow' },
        h('h1', { class: 'display' }, 'No list lives here.'),
        h('p', { class: 'lede' }, 'Check the link you were sent, or ', h('a', { href: '/' }, 'make a list of your own'), '.')),
    }
  }

  const user = auth.user
  const mine = user?.id === list.owner_id
  // The owner never loads pledges, so the surprise survives.
  const [rows, held] = await Promise.all([items.of(list.owner_id), mine ? new Map() : pledges.heldOn(list.owner_id)])

  async function claim(item, button) {
    if (!user) {
      go(`/signin?next=${encodeURIComponent(`/${list.handle}`)}`)
      return
    }
    button.disabled = true
    try {
      const first = await pledges.make(user, item, list.owner_id)
      flash(first ? 'It’s yours. Nobody else sees your name on it.' : 'Someone got there first.')
    } catch (err) {
      flash(say(err))
    }
    await render()
  }

  async function unclaim(pledge, button) {
    button.disabled = true
    try {
      await pledges.undo(pledge.id)
      flash('Released. Someone else can get it now.')
    } catch (err) {
      flash(say(err))
    }
    await render()
  }

  function tagFor(item, index) {
    if (mine) return tag(item, index)
    const pledge = held.get(item.id)
    if (pledge && pledge.owner_id === user?.id) {
      return tag(item, index, {
        state: 'mine',
        actions: h('button', { class: 'link', onClick: (e) => unclaim(pledge, e.target) }, 'Changed my mind'),
      })
    }
    if (pledge) return tag(item, index, { state: 'taken' })
    return tag(item, index, {
      actions: h('button', { class: 'btn small', onClick: (e) => claim(item, e.target) }, 'I’ll get this'),
    })
  }

  const name = list.title || `${list.handle}’s wantlist`
  const free = rows.filter((item) => !held.has(item.id)).length
  return {
    title: name,
    page: 'list',
    node: h('main', null,
      mine && h('p', { class: 'notice' },
        h('strong', null, 'This is your list as friends see it,'), ' minus who’s getting what. ',
        h('a', { href: '/edit' }, 'Back to editing'), '.'),
      h('header', { class: 'list-head' },
        h('p', { class: 'kicker' }, `wantlist / ${list.handle}`),
        h('h1', { class: 'display' }, name),
        list.note && h('p', { class: 'lede quote' }, list.note),
        !mine && rows.length > 0 && h('p', { class: 'tally' },
          free === 0 ? 'Everything’s spoken for.' : `${free} of ${rows.length} still up for grabs`)),
      rows.length
        ? h('div', { class: 'tags' }, rows.map(tagFor))
        : h('div', { class: 'empty' }, h('p', { class: 'display small' }, 'Nothing on this list yet.')),
      !mine && !user && rows.length > 0 && h('p', { class: 'hint center' }, 'You’ll sign in when you claim something, so you can change your mind later.'),
      !mine && h('aside', { class: 'cta' },
        h('p', { class: 'display small' }, 'Want one of these?'),
        h('a', { href: '/', class: 'btn' }, 'Make your own wantlist')),
    ),
  }
}

// ── Start ───────────────────────────────────────────────────────────────

await auth.ready
auth.onChange(() => {
  // Another tab signed in or out. The callback page handles its own change.
  if (location.pathname !== '/auth/callback') render()
})
render()
