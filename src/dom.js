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
