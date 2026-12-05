// Creates the tables and sets their access rules. Run once per project, and
// again after changing scripts/schema.js:
//
//   npm run setup
//
// Needs, in .env.local:
//   VITE_INTERLUDE_PROJECT_ID   the project
//   INTERLUDE_API_KEY           a project API key (creates tables)
//   INTERLUDE_OWNER_EMAIL       your Interlude account (sets access rules)
// It asks for your Interlude password; it is never stored.

import { createInterface } from 'node:readline'
import { createClient } from 'interlude-sdk'
import { tables } from './schema.js'

const projectId = process.env.VITE_INTERLUDE_PROJECT_ID
const apiKey = process.env.INTERLUDE_API_KEY
const email = process.env.INTERLUDE_OWNER_EMAIL
const baseUrl = process.env.VITE_INTERLUDE_BASE_URL || undefined

if (!projectId || !apiKey || !email) {
  console.error('Set VITE_INTERLUDE_PROJECT_ID, INTERLUDE_API_KEY and INTERLUDE_OWNER_EMAIL in .env.local.')
  process.exit(1)
}

const server = createClient({ projectId, apiKey, baseUrl })
for (const [name, { columns }] of Object.entries(tables)) {
  const { added } = await server.table(name).create(columns)
  console.log(added.length ? `${name}: added ${added.join(', ')}` : `${name}: up to date`)
}

const owner = createClient({ projectId, baseUrl })
await owner.account.signIn({ email, password: process.env.INTERLUDE_OWNER_PASSWORD || await askSecret(`Interlude password for ${email}: `) })
for (const [name, { access }] of Object.entries(tables)) {
  await owner.table(name).setAccess(access)
  console.log(`${name}: access set`)
}
await owner.account.signOut()

function askSecret(prompt) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  // Echo nothing after the prompt.
  rl._writeToOutput = (text) => { if (text.startsWith(prompt)) rl.output.write(prompt) }
  return new Promise((resolve) => rl.question(prompt, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer) }))
}
