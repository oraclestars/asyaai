-- ============================================================================
-- ASYAAI — 010: konfigurasi routing LLM & rate limit ke app_settings
-- Owner bisa mengubah nilai ini realtime via Owner Panel (PUT /settings).
-- Worker membaca: settings.routing (LLM_ROUTES_*), settings.limits (RPM/RPD),
-- settings.models (MODEL_*), settings.prompts — env hanya fallback.
-- Seed pakai ON CONFLICT DO NOTHING agar edit Owner tidak tertimpa.
-- Jalankan di Supabase SQL Editor.
-- ============================================================================

insert into public.app_settings (key, value) values
(
  'routing',
  '{
    "main": [
      {"provider": "groq", "model": "llama-3.3-70b-versatile"},
      {"provider": "gemini", "model": "gemini-2.0-flash"},
      {"provider": "openrouter", "model": "meta-llama/llama-3.3-70b-instruct:free"},
      {"provider": "zai", "model": "glm-4.5"},
      {"provider": "novita", "model": "meta-llama/llama-3.1-70b-instruct"},
      {"provider": "sambanova", "model": "Meta-Llama-3.1-70B-Instruct"},
      {"provider": "cohere", "model": "command-a-plus-05-2026"},
      {"provider": "anthropic", "model": "claude-3-5-haiku-latest"},
      {"provider": "cloudflare_workers_ai", "model": "@cf/meta/llama-3.1-8b-instruct"},
      {"provider": "deepseek", "model": "deepseek-chat"},
      {"provider": "pollinations", "model": "openai"}
    ],
    "code": [
      {"provider": "groq", "model": "llama-3.3-70b-versatile"},
      {"provider": "gemini", "model": "gemini-2.0-flash"},
      {"provider": "openrouter", "model": "qwen/qwen-2.5-coder-32b-instruct:free"},
      {"provider": "novita", "model": "meta-llama/llama-3.1-70b-instruct"},
      {"provider": "zai", "model": "glm-4.5"},
      {"provider": "cloudflare_workers_ai", "model": "@cf/qwen/qwen2.5-coder-32b-instruct"},
      {"provider": "deepseek", "model": "deepseek-chat"},
      {"provider": "pollinations", "model": "qwen-coder"}
    ],
    "deep": [
      {"provider": "groq", "model": "deepseek-r1-distill-llama-70b"},
      {"provider": "gemini", "model": "gemini-2.0-flash"},
      {"provider": "openrouter", "model": "deepseek/deepseek-r1:free"},
      {"provider": "zai", "model": "glm-4.5"},
      {"provider": "anthropic", "model": "claude-3-5-haiku-latest"},
      {"provider": "sambanova", "model": "Meta-Llama-3.1-70B-Instruct"},
      {"provider": "pollinations", "model": "deepseek-r1"}
    ]
  }'::jsonb
)
on conflict (key) do nothing;

insert into public.app_settings (key, value) values
(
  'limits',
  '{
    "chatRpm": 20,
    "authRpm": 10,
    "guestRpm": 5,
    "guestRpd": 100,
    "imageRpm": 12,
    "voiceRpm": 15,
    "gatewayRpm": 120,
    "gatewayRpd": 5000,
    "timeoutMs": 60000
  }'::jsonb
)
on conflict (key) do nothing;

-- Catatan kuota member (harga/token) TIDAK di sini: sudah live di tabel
-- memberships (harga, token_harian, max_token_per_kirim, max_image, model)
-- dan bisa diubah Owner Panel tab "Harga & Token".
