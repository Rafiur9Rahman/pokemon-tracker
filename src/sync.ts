// Optional cross-device sync. The app works entirely without it: if the two
// environment variables are absent, syncConfigured is false and nothing here
// runs, so the offline-first behaviour is untouched.
//
// The local save stays the source of truth. Sync only ever merges, using the
// same mergeCollections the backup import uses, which resolves per species by
// whichever decision is newer. That makes the order changes arrive in
// irrelevant, so there is no conflict handling to get wrong.
import { isTauri } from "@tauri-apps/api/core";
import { mergeCollections, parseCollection, type Collection } from "./domain";
import type { SupabaseClient, User } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Sync is deliberately off in the desktop app, even when the keys are present.
// OAuth cannot complete inside the Tauri webview: Google refuses sign-in from
// embedded webviews, and redirecting back to a tauri:// origin is not something
// a provider will do. Showing sign-in buttons that cannot work would be worse
// than not showing them. Lifting this needs the system browser plus a deep link
// back into the app, which is its own piece of work.
export const syncConfigured = Boolean(url && anonKey) && !isTauri();

export type SyncProvider = "github" | "google";

let clientPromise: Promise<SupabaseClient> | null = null;
// Loaded on demand so the client is not in the bundle for people who never
// sign in, and never fetched at all when sync is unconfigured.
function client(): Promise<SupabaseClient> {
  if (!syncConfigured)
    throw new Error("Sync is not configured on this deployment.");
  clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true },
    }),
  );
  return clientPromise;
}

export async function currentUser(): Promise<User | null> {
  if (!syncConfigured) return null;
  const { data } = await (await client()).auth.getUser();
  return data.user ?? null;
}

export async function onAuthChange(fn: (user: User | null) => void) {
  if (!syncConfigured) return () => {};
  const { data } = (await client()).auth.onAuthStateChange((_event, session) =>
    fn(session?.user ?? null),
  );
  return () => data.subscription.unsubscribe();
}

export async function signIn(provider: SyncProvider) {
  const { error } = await (
    await client()
  ).auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin },
  });
  if (error) throw new Error(error.message);
}

export async function signOut() {
  await (await client()).auth.signOut();
}

// Returns null when the account has never synced, which is not an error.
export async function pull(): Promise<Collection | null> {
  const supabase = await client();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await supabase
    .from("collections")
    .select("data")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.data) return null;
  // Validated like any other untrusted input: a bad remote row must not be
  // able to damage what is on this device.
  return parseCollection(data.data);
}

export async function push(collection: Collection) {
  const supabase = await client();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  const { error } = await supabase.from("collections").upsert(
    {
      user_id: auth.user.id,
      data: collection,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(error.message);
}

// Removes the account and everything stored for it. The row goes with the user
// through the cascade, so one call covers both. The copy on this device is left
// alone: deleting an account is not the same as wanting your collection gone,
// and the caller decides what to do with it.
export async function deleteAccount() {
  const supabase = await client();
  const { error } = await supabase.rpc("delete_own_account");
  if (error)
    throw new Error(
      error.message.includes("Could not find the function")
        ? "The database is missing delete_own_account. Run supabase/schema.sql in the SQL editor."
        : error.message,
    );
  // The account is gone, so the token is already dead. A normal sign-out would
  // try to revoke it on the server and fail; clearing the local session is both
  // sufficient and the only thing that can still succeed.
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
}

// Merge whatever is on the server into what is here, then send the result back
// so both sides agree. Returns the merged collection to save locally.
export async function reconcile(local: Collection): Promise<Collection> {
  const remote = await pull();
  const merged = remote ? mergeCollections(local, remote) : local;
  await push(merged);
  return merged;
}
