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
It also adds a check constraint so only version 2 collections can be stored.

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

1. Sign in on one device and mark a few species.
2. Sign in on another and confirm they appear.
3. Un-catch something on one device, sync, and confirm it stays un-caught. This
   is the case that a naive merge gets wrong.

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

## Still to do after the dashboard work

- Wire the sign-in controls into Settings and show sync state in the interface.
- Account deletion and data export, which matter once you hold people's emails.
  Export already exists; deletion does not.
- Desktop sign-in. Tauri needs the system browser plus a deep link back, so it
  is worth doing after the web flow is proven.
