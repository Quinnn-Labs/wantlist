# Wantlist

A list of things you'd like, behind one link. Friends mark what they're
getting so nobody doubles up, and the list's owner never sees who chose what.

It is a static site with no server of its own. Sign-in, data and every rule
about who can do what live in [Interlude](https://useinterlude.com), reached
only through `interlude-sdk`.

## How it works

| Table | Holds | Anyone | Signed-in user |
|---|---|---|---|
| `lists` | one per user: address (`/ada`), title, a line for friends | reads | writes their own |
| `items` | title, link, price, note | reads | writes their own |
| `claims` | "I'll get this": who claimed which item | reads | adds and removes their own |

The rules are in [scripts/schema.js](scripts/schema.js) and are enforced by
the database, not by this code. `claims.item_id` is unique, so an item can only
be claimed once. Whoever tries second gets "Someone got there first."

The list's owner is never shown claims, so the surprise survives. Claims are
still publicly readable (visitors need them to see what's taken), so a
determined owner could look them up. They hold a user ID, never a name.

## Run it

```bash
npm install
npm run setup    # once per project: creates the tables and their access rules
npm run dev
```

`npm run setup` signs in as you, the project's owner, and asks for your
Interlude email and password. Neither is stored, and no API key is needed
anywhere. To develop against a local Interlude API instead, see
`.env.example`, and run setup with that API's settings in the environment. Run it again whenever `scripts/schema.js` changes.

For Google and GitHub sign-in, turn them on under the project's Authentication
screen and add `https://<your site>/auth/callback` (and
`http://localhost:5173/auth/callback` for development) as a redirect URL.

## Deploy (Cloudflare Workers)

Connected to this repository with Workers Builds: every push to `main` runs
`npm run build` and `npx wrangler deploy`.

- The project ID and publishable key are in `.env.production`. Both are public
  by design, so they live in the repository rather than in Cloudflare.
- `wrangler.jsonc` serves `dist/` and answers unknown paths with
  `index.html`, so the app routes `/ada` itself.
- The build writes `dist/_headers` with a Content-Security-Policy that allows
  only Interlude's address, taken from the SDK.

## Known limits

- **Claims can't be cleared by the list's owner.** Interlude's access rules
  give each row one owner, and a claim's owner is the person who claimed. A
  signed-in stranger could claim every item, and the owner could not undo it.
- **No photos.** Interlude storage still needs a secret API key, so a site
  without a server can't upload. Items link to the shop instead.
- **Shared links have no preview card.** The page is built in the browser, so
  link previews show the site's generic description.
