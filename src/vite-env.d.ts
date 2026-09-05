/// <reference types="vite/client" />
// Only the variables this project reads. Both are optional: without them the
// app runs without sync.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
