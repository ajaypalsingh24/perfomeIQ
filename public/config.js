// Optional manual settings. Leave this file as it is in normal use:
//   - on localhost, the Node server tells the app to use the local backend;
//   - on Vercel, /api/config supplies the Supabase settings from environment variables.
// Fill these in only if you host the "public" folder somewhere with no /api/config
// (for example Netlify with Supabase edge functions). The anon key is designed to be
// public. Never put the Claude API key or the Supabase service-role key here.
window.VAKIL_CONFIG = {
  BACKEND: "",          // "" = ask /api/config, or "local", or "supabase"
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
};
