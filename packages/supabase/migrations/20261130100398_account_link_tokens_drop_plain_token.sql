-- APPLY AFTER DEPLOYING r4/auth (platform), never before: until then main's
-- start route writes the plain token, and the check below would refuse it.
-- Needs 20261130100300_account_link_tokens_token_hash.sql first.
--
-- Fermi: no plain Google-link claim token is kept any more (security review
-- round 3, S-03). The deployed start route writes only token_hash and the
-- claim route looks rows up by it (apps/platform/lib/auth/account-link-token.ts),
-- so the plain column is emptied and can never be written again. The column
-- itself stays (always null), so nothing that still names it breaks.

-- A link main made between 20261130100300 and the deploy has its hash from
-- the trigger; this only covers one the trigger could not see.
update public.account_link_tokens
   set token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')
 where token is not null
   and token_hash is null
   and expires_at > now();

drop trigger if exists account_link_tokens_hash_plain_token on public.account_link_tokens;
drop function if exists public.account_link_tokens_hash_plain_token();

update public.account_link_tokens set token = null where token is not null;

alter table public.account_link_tokens drop constraint if exists account_link_tokens_token_key;
drop index if exists public.account_link_tokens_token_idx;

alter table public.account_link_tokens drop constraint if exists account_link_tokens_no_plain_token;
alter table public.account_link_tokens
    add constraint account_link_tokens_no_plain_token check (token is null);
