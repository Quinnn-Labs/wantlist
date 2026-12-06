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
| `items` | title, link, price, note, photo | reads | writes their own |
| `pledges` | "I'll get this": who pledged which item, on whose list | reads | adds and removes their own; the list's owner can clear any on their list |

The rules are in [scripts/schema.js](scripts/schema.js) and are enforced by
the database, not by this code. A pledge belongs to the person pledging
(`owner_id`), and names the list's owner in `list_owner`, the table's
*manager column*: Interlude lets that user read and delete the row too, but
never write one. That is how the list's owner can reset claims when someone
has called dibs on everything.

The first pledge on an item wins. The app reads only pledges whose
`list_owner` is the list's real owner, oldest first, so a pledge naming
someone else is simply ignored. If two people pledge at once, the later one
sees "Someone got there first" and its pledge is removed.

The list's owner is never shown pledges, so the surprise survives. Pledges are
still publicly readable (visitors need them to see what's taken), so a
determined owner could look them up. They hold a user ID, never a name.

## Photos

An item can have a photo. The browser shrinks it (at most 1600 px, as WebP)
and uploads it straight to Interlude storage as the signed-in user, marked
public, and the item keeps only the file's ID in `photo`. Visitors see it
through the file's permanent public link, with no sign-in.

Uploads from users are off in an Interlude project until the owner allows
them. `npm run setup` does, with the limits in
[scripts/schema.js](scripts/schema.js): JPEG, PNG, WebP or GIF, 5 MB per
file and 50 MB per user. Interlude enforces them; a user's files can only
be deleted by that user. Replacing or removing a photo, or removing its item,
deletes the old file.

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
  only Interlude's address and its storage origin, both taken from the SDK.

## Known limits

- **A deleted account's photos stay.** Interlude keeps an end user's files
  as the project's when the user is deleted, and their public links keep
  working until the project owner deletes the files.
- **Shared links have no preview card.** The page is built in the browser, so
  link previews show the site's generic description.
