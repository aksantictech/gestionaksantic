export const supabaseUrl = process.env.NEXT_PUBLIC_GESTION_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;

export const supabaseAnonKey = process.env.NEXT_PUBLIC_GESTION_SUPABASE_URL
  ? process.env.NEXT_PUBLIC_GESTION_SUPABASE_ANON_KEY
  : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
