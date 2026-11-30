-- Fermi: the Google-link claim token is kept only as its sha256 (security
-- review round 3, S-03).
--
-- account_link_tokens holds the single-use token an admin's "link Google"
-- link carries (/link-google/claim?token=...), which the claim route trades
-- for a magic-link sign-in as the employee. It was stored in plain text, and
-- anon and authenticated still held SELECT: nothing was readable only because
-- RLS is on with no policies, so one permissive policy added later would hand
-- out sign-ins. Now, like team_invites.token_hash, computer_sign_ins.secret_hash
-- and auth_step_up_proofs.token_hash, only the hash is kept and looked up.
--
-- Backward compatible with the code on main: its start route still writes
-- the plain token and its claim route still finds the row by it. The trigger
-- below hashes such a token on the way in, so a link made before the deploy
-- still opens after it (the new claim route looks up by hash). The plain
-- column goes empty in 20261130100398, after the deploy.

alter table public.account_link_tokens add column if not exists token_hash text;

-- The new start route writes only the hash.
alter table public.account_link_tokens alter column token drop not null;

-- Links still open (they live 20 minutes) keep working through the deploy.
update public.account_link_tokens
   set token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')
 where token is not null
   and token_hash is null
   and expires_at > now();

create unique index if not exists account_link_tokens_token_hash_key
    on public.account_link_tokens (token_hash)
    where token_hash is not null;

-- Until 20261130100398: main's start route writes the plain token only.
create or replace function public.account_link_tokens_hash_plain_token()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
    if new.token is not null then
        new.token_hash := encode(sha256(convert_to(new.token, 'UTF8')), 'hex');
    end if;
    return new;
end;
$$;

revoke all on function public.account_link_tokens_hash_plain_token() from public, anon, authenticated;

drop trigger if exists account_link_tokens_hash_plain_token on public.account_link_tokens;
create trigger account_link_tokens_hash_plain_token
    before insert or update of token on public.account_link_tokens
    for each row execute function public.account_link_tokens_hash_plain_token();

-- Service role only (the start and claim routes). 20261108185654 took
-- INSERT, UPDATE and DELETE from the browser roles; SELECT went too.
revoke all on public.account_link_tokens from public, anon, authenticated;
grant all on public.account_link_tokens to service_role;
