// Creates the tables, sets their access rules, and lets users upload photos. Run once per project, and
// again after changing scripts/schema.js:
//
//   npm run setup
//
// It signs in as you, the project's owner, so it needs no API key. It asks
// for your Interlude email and password; neither is stored. The project comes
// from .env.production.

import { createInterface } from 'node:readline'
import { createClient } from 'interlude-sdk'
import { storage, tables } from './schema.js'

const projectId = process.env.VITE_INTERLUDE_PROJECT_ID
const baseUrl = process.env.VITE_INTERLUDE_BASE_URL || undefined

if (!projectId) {
  console.error('VITE_INTERLUDE_PROJECT_ID is missing from .env.production.')
  process.exit(1)
}

const email = process.env.INTERLUDE_OWNER_EMAIL || await ask('Interlude email: ')
const password = process.env.INTERLUDE_OWNER_PASSWORD || await ask('Interlude password: ', { hidden: true })

const owner = createClient({ projectId, baseUrl })
await owner.account.signIn({ email, password })
for (const [name, { columns, access }] of Object.entries(tables)) {
  const { added } = await owner.table(name).create(columns)
  await owner.table(name).setAccess(access)
  console.log(added.length ? `${name}: added ${added.join(', ')}; access set` : `${name}: up to date; access set`)
}
await owner.storage.setAccess(storage)
console.log('storage: photo uploads on')
await owner.account.signOut()

function ask(prompt, { hidden = false } = {}) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  // For the password, echo the prompt and nothing typed after it.
  if (hidden) rl._writeToOutput = (text) => { if (text.startsWith(prompt)) rl.output.write(prompt) }
  return new Promise((resolve) => rl.question(prompt, (answer) => {
    rl.close()
    if (hidden) process.stdout.write('\n')
    resolve(answer.trim())
  }))
}
