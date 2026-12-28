// Env types — standalone, no dependency on vite/client package types
// agar build Vercel/Netlify tidak bergantung ke devDependencies resolution.

interface ImportMetaEnv {
  readonly BASE_URL: string;
  readonly MODE: string;
  readonly DEV: boolean;
  readonly PROD: boolean;
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_GAS_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
