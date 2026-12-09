do $$ begin
-- ============================================================================
-- ASYAAI — 005 BYOK client-sealed
--
-- Before: the Worker encrypted the API key with BYOK_ENCRYPTION_KEY and could
-- therefore decrypt it again. The operator (and anyone holding that secret or a
-- database dump) could recover customer keys.
--
-- After: the browser derives a key with PBKDF2 from the user's passphrase,
-- seals the API key with AES-GCM, and only the sealed blob is stored. The Worker
-- never receives that passphrase, so it cannot open the blob at rest. To call a
-- provider, the browser sends the key per request over TLS; it is used once and
-- never written to storage or logs.
--
-- Existing rows encrypted with the old server key cannot be opened by this
-- design. Users must re-save their key once after this migration.
-- Safe to re-run.
-- ============================================================================

alter table public.byok_credentials add column kdf_salt text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.byok_credentials add column kdf_iterations integer;
exception when others then raise notice 'skip: %', sqlerrm; end $$;



comment on column public.byok_credentials.encrypted_key is
  'AES-GCM ciphertext sealed in the browser. Server holds no key that can open it.';


comment on column public.byok_credentials.kdf_salt is
  'PBKDF2 salt (base64) used to derive the user wrapping key in the browser.';



-- Optional: drop rows we can no longer open so the UI asks for a re-save.
-- delete from public.byok_credentials where kdf_salt is null;

