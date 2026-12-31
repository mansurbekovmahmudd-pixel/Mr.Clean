(function () {
  const config = window.MRCLEAN_SUPABASE_CONFIG;
  if (!config || !config.url || !config.anonKey || config.url.includes("YOUR_")) {
    console.warn("Supabase config is missing. Copy supabase-config.example.js to supabase-config.js and add project credentials.");
    window.mrcleanSupabase = null;
    return;
  }

  if (!window.supabase) {
    console.error("Supabase CDN is unavailable.");
    window.mrcleanSupabase = null;
    return;
  }

  window.mrcleanSupabase = window.supabase.createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    },
    realtime: {
      params: { eventsPerSecond: 10 }
    }
  });
})();
