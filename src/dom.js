import { InterludeError } from 'interlude-sdk'

// h('a', { href, class: 'x', onClick }, 'text', child). Children are added as
// text or nodes, never as HTML, so nothing a user typed can become markup.
export function h(tag, props, ...children) {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue
    if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value)
    else if (key === 'class') el.className = value
    else el.setAttribute(key, value === true ? '' : value)
  }
  for (const child of children.flat()) {
    if (child != null && child !== false) el.append(child)
  }
  return el
}

// Only http(s) links are ever rendered, so a stored "javascript:" link is inert.
export function safeUrl(raw) {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

// What someone pastes into the link field: "shop.com/kettle" becomes https://.
export function normalizeLink(raw) {
  const text = raw.trim()
  if (!text) return null
  return safeUrl(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`)
}

export function hostOf(url) {
  return new URL(url).hostname.replace(/^www\./, '')
}

const messages = {
  invalid_credentials: "That email and password don't match.",
  email_already_exists: 'There is already an account with that email. Sign in instead.',
  password_too_short: 'Use at least 8 characters for your password.',
  rate_limited: 'Too many tries from here. Give it a while and try again.',
  storage_user_full: 'You’ve used all your photo space. Remove a photo from another item first.',
  storage_file_too_large_for_project: 'That photo is too large. Try a smaller one.',
  storage_content_type_not_allowed: 'Use a JPEG, PNG, WebP or GIF photo.',
  upload_failed: 'The photo didn’t upload. Try again.',
  storage_end_user_uploads_off: 'Photos aren’t switched on yet. Save the item without one for now.',
}

// A sentence for a person, never a status code.
export function say(err) {
  console.error(err)
  if (err instanceof InterludeError) {
    if (messages[err.code]) return messages[err.code]
    if (!err.status) return "Couldn't reach the server. Check your connection and try again."
  }
  return 'Something went wrong. Please try again.'
}

// Disables a form's controls while its request runs, so it can't be sent twice.
export async function busy(form, task) {
  const controls = [...form.querySelectorAll('button, input, textarea')]
  controls.forEach((c) => { c.disabled = true })
  try {
    return await task()
  } finally {
    controls.forEach((c) => { c.disabled = false })
  }
}

let flashTimer
export function flash(text) {
  let el = document.getElementById('flash')
  if (!el) {
    el = h('div', { id: 'flash', role: 'status', 'aria-live': 'polite' })
    document.body.append(el)
  }
  el.textContent = text
  el.classList.add('shown')
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => el.classList.remove('shown'), 3200)
}

// Inline icons. Constant markup only, never anything a user typed, so setting
// innerHTML here cannot inject anything.
const icons = {
  tag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12.6V4.5A1.5 1.5 0 0 1 4.5 3h8.1a1.5 1.5 0 0 1 1.06.44l7 7a1.5 1.5 0 0 1 0 2.12l-8.1 8.1a1.5 1.5 0 0 1-2.12 0l-7-7A1.5 1.5 0 0 1 3 12.6Z" fill="currentColor"/><circle cx="8" cy="8" r="1.9" fill="var(--paper)"/></svg>',
  arrow: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  google: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  github: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>',
}

export function icon(name) {
  const el = document.createElement('span')
  el.className = `icon icon-${name}`
  el.innerHTML = icons[name]
  return el
}
