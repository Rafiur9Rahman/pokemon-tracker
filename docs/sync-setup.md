# Setting up sync

Everything on the code side is done. This is the part that has to happen in the
Supabase dashboard, and it is the only part that needs you.

Until the two environment variables below are set, the app runs exactly as it
does today: no account, saved on the device, fully offline. Sync is opt-in and
cannot break the offline path.

## 1. Create the project

1. Go to supabase.com and create a project. The free plan is enough: a
   collection is at most a few kilobytes, so thousands of people fit in the
   free database allowance.
2. Note the region closest to you.

Be aware that free projects pause after a period of inactivity. The first
request after a pause is slow, and can fail. Check the current behaviour on
your plan before you rely on it for anything you care about.

## 2. Create the table

Open **SQL Editor**, paste the whole of [`supabase/schema.sql`](../supabase/schema.sql),
and run it.

It creates one `collections` row per person, switches on row level security,
and adds four policies so nobody can read or write a row that is not theirs.
It also adds a check constraint so only version 2 collections can be stored,
and a `delete_own_account()` function behind the Delete account button.

The file is safe to re-run, so run it again whenever it changes. **If you set
Supabase up before account deletion existed, re-run it now**, or that button
will return an error.

Row level security is the important part. The anon key is public in the
frontend build by design; RLS is what stops it being useful to anyone else.

## 3. Turn on sign-in

Go to **Authentication → Providers** and enable **GitHub**, **Google**, or both.

Each needs an OAuth app on that provider's side, which gives you a client ID
and secret to paste into Supabase. Supabase shows you the exact callback URL to
register.

OAuth is deliberate rather than email and password: Supabase's built-in email
sender is rate limited on the free plan, so email signup would need a separate
mail provider, plus verification and password reset flows. OAuth avoids all of
that.

Then go to **Authentication → URL Configuration** and add the site URL and the
redirect URLs:

- `https://pokemon-tracker-rho-eight.vercel.app`
- `http://localhost:1420` for local development

## 4. Give the app the keys

From **Project Settings → API**, copy the project URL and the anon public key.

Locally:

```sh
cp .env.example .env.local
# fill in both values, then restart the dev server
```

On Vercel, add the same two names under **Settings → Environment Variables**,
then redeploy:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

`.env.local` is gitignored. Do not commit it. Note that the anon key is not a
secret; the service role key is, and this project never uses it.

## 5. Check it works

Steps 1 to 4 are done and web sign-in is confirmed working. What remains is the
merge behaviour, which no amount of unit testing fully replaces, because it is
the case that would lose data quietly rather than loudly.

Worth doing once, by hand, on two real devices:

1. Sign in on both. Mark a few species on the phone, then open the laptop and
   confirm they arrive.
2. Now the case that matters. On the laptop, mark something new. **Before it
   syncs**, on the phone, mark something different. Let both sync. Both catches
   should survive; neither device should overwrite the other.
3. Then the harder one. Un-catch a species on the phone and let it sync. Open
   the laptop, sync, and confirm it stays un-caught rather than coming back.
   A union merge fails this, which is why each species carries its own
   timestamp.
4. Turn off the network on one device, change a few things, come back online,
   and confirm the changes arrive rather than being discarded.

## How merging works

Version 2 collections timestamp each species rather than the collection as a
whole:

```json
{
  "version": 2,
  "entries": { "25": { "c": true, "t": 1757000000000 } },
  "updatedAt": "2026-09-05T12:00:00.000Z"
}
```

Merging keeps, for each species, whichever decision is newer. That is
commutative, associative and idempotent, so both devices reach the same answer
no matter what order changes arrive in, and un-catching survives a merge. A
union of caught lists cannot do that: it can never express un-catching, so a
release on one device would be undone by the next sync.

Because of this the server needs no conflict logic at all. It stores a document
and hands it back.

## Still to do

- Test account deletion with a throwaway sign-in. It is implemented and the
  privacy policy now points at it, but nobody has run it end to end, because
  doing so means deleting a real account.
- Desktop sign-in. Sync is off in the Tauri app on purpose: OAuth cannot
  complete inside its webview. It needs the system browser plus a deep link
  back. The single guard to remove is in `src/sync.ts`, where `syncConfigured`
  checks `isTauri()`.
