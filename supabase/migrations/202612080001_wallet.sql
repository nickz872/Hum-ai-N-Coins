-- Run as the database owner. No browser role or service role can edit balances directly.
begin;

create table public.treasury (
  id boolean primary key default true check (id),
  balance numeric(40,0) not null check (balance >= 0),
  admin_wallet_id uuid
);
insert into public.treasury (balance) values (39000000000000000000005);

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(full_name) between 1 and 100),
  name_key text not null unique check (name_key = lower(trim(regexp_replace(full_name, '\s+', ' ', 'g')))),
  dob_hash text not null check (dob_hash ~ '^\$2[aby]\$12\$[./A-Za-z0-9]{53}$'),
  balance numeric(40,0) not null default 0 check (balance >= 0),
  is_admin boolean not null default false,
  color text not null default '#ff2e88' check (color in ('#ff2e88','#2b6bff','#ffd23f','#ff7a1a','#12c7c0','#7b2bff')),
  created_at timestamptz not null default clock_timestamp()
);
create unique index wallets_one_admin on public.wallets ((is_admin)) where is_admin;
alter table public.treasury add constraint treasury_admin_fk foreign key (admin_wallet_id)
  references public.wallets(id) deferrable initially deferred;

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('opened','release','send')),
  actor_id uuid not null references public.wallets(id),
  target_id uuid references public.wallets(id),
  amount numeric(40,0) not null check (amount >= 0),
  text text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index activity_newest on public.activity (created_at desc, id desc);

-- Only a keyed IP digest is stored. A rolling cooldown begins with the first attempt.
create table public.login_attempts (
  ip_key text primary key,
  started_at timestamptz not null,
  attempts integer not null check (attempts > 0)
);

alter table public.treasury enable row level security;
alter table public.wallets enable row level security;
alter table public.activity enable row level security;
alter table public.login_attempts enable row level security;
revoke all on public.treasury, public.wallets, public.activity, public.login_attempts from public, anon, authenticated, service_role;

-- The singleton row serializes registrations and releases, including the very first signup.
create function public.guard_wallet_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare existing_admin uuid;
begin
  if TG_OP = 'INSERT' then
    select admin_wallet_id into existing_admin from public.treasury where id = true for update;
    if not found then raise exception 'Treasury is not initialized.'; end if;
    if NEW.balance <> 0 then raise exception 'New wallets must start at zero.'; end if;
    if existing_admin is null then
      NEW.is_admin := true;
      update public.treasury set admin_wallet_id = NEW.id where id = true;
    elsif NEW.is_admin then
      raise exception 'An admin already exists.';
    end if;
    return NEW;
  end if;
  if TG_OP = 'DELETE' then raise exception 'Wallets cannot be deleted. Use the owner-only test reset script.'; end if;
  if NEW.id is distinct from OLD.id or NEW.is_admin is distinct from OLD.is_admin
    or NEW.name_key is distinct from OLD.name_key or NEW.full_name is distinct from OLD.full_name
    or NEW.dob_hash is distinct from OLD.dob_hash then
    raise exception 'Wallet identity and admin status are permanent.';
  end if;
  return NEW;
end $$;
create trigger wallet_identity before insert or update or delete on public.wallets
for each row execute function public.guard_wallet_identity();

create function public.consume_login_attempt(ip_digest text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare attempts_row public.login_attempts;
begin
  if ip_digest !~ '^[a-f0-9]{64}$' then raise exception 'Invalid IP digest.'; end if;
  insert into public.login_attempts as a (ip_key, started_at, attempts)
  values (ip_digest, clock_timestamp(), 1)
  on conflict (ip_key) do update set
    attempts = case when a.started_at <= clock_timestamp() - interval '15 minutes' then 1 else least(a.attempts + 1, 11) end,
    started_at = case when a.started_at <= clock_timestamp() - interval '15 minutes' then clock_timestamp() else a.started_at end
  returning * into attempts_row;
  -- Remove expired IP digests on subsequent traffic; no raw IPs or DOBs are retained here.
  delete from public.login_attempts where started_at < clock_timestamp() - interval '1 day';
  return jsonb_build_object('allowed', attempts_row.attempts <= 10,
    'retry_after', greatest(1, ceil(extract(epoch from (attempts_row.started_at + interval '15 minutes' - clock_timestamp())))));
end $$;

-- Existing hashes are returned only to the trusted server, which must verify DOB before signing a session.
create function public.register_wallet(display_name text, normalized_name text, birthday_hash text, avatar_color text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w public.wallets;
begin
  perform 1 from public.treasury where id = true for update;
  select * into w from public.wallets where name_key = normalized_name;
  if found then return jsonb_build_object('id', w.id, 'dob_hash', w.dob_hash); end if;
  insert into public.wallets(full_name, name_key, dob_hash, color)
    values (display_name, normalized_name, birthday_hash, avatar_color) returning * into w;
  insert into public.activity(type, actor_id, amount, text)
    values ('opened', w.id, 0, w.full_name || ' opened a wallet.');
  return jsonb_build_object('id', w.id, 'dob_hash', w.dob_hash);
end $$;

create function public.release_from_treasury(admin_id uuid, amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare remaining numeric; wallet_count bigint; total numeric; admin_name text;
begin
  if amount is null or amount::text !~ '^[0-9]+([.]0+)?$' or amount <= 0 or amount >= 1e40 then
    raise exception 'Enter a whole number greater than zero (up to 40 digits).';
  end if;
  select balance into remaining from public.treasury where id = true for update;
  if not found then raise exception 'Treasury is not initialized.'; end if;
  select full_name into admin_name from public.wallets where id = admin_id and is_admin;
  if not found then raise exception 'Only the admin can release units.'; end if;
  perform id from public.wallets order by id for update;
  select count(*) into wallet_count from public.wallets;
  total := amount * wallet_count;
  if total > remaining then raise exception 'Not enough units in the Treasury.'; end if;
  update public.treasury set balance = balance - total where id = true;
  update public.wallets set balance = balance + amount;
  insert into public.activity(type, actor_id, amount, text)
    values ('release', admin_id, amount, admin_name || ' released units to all ' || wallet_count || ' wallets.');
end $$;

create function public.send_units(from_id uuid, to_id uuid, amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare sender public.wallets; recipient public.wallets;
begin
  if amount is null or amount::text !~ '^[0-9]+([.]0+)?$' or amount <= 0 or amount >= 1e40 then
    raise exception 'Enter a whole number greater than zero (up to 40 digits).';
  end if;
  if from_id = to_id then raise exception 'Choose another member.'; end if;
  -- Consistent lock order prevents opposing transfers from deadlocking.
  perform id from public.wallets where id in (from_id, to_id) order by id for update;
  select * into sender from public.wallets where id = from_id;
  if not found then raise exception 'Sender wallet was not found.'; end if;
  select * into recipient from public.wallets where id = to_id;
  if not found then raise exception 'Recipient wallet was not found.'; end if;
  if sender.balance < amount then raise exception 'Not enough units in your wallet.'; end if;
  update public.wallets set balance = balance - amount where id = from_id;
  update public.wallets set balance = balance + amount where id = to_id;
  insert into public.activity(type, actor_id, target_id, amount, text)
    values ('send', from_id, to_id, amount, sender.full_name || ' sent units to ' || recipient.full_name || '.');
end $$;

-- Cast every unit amount to text BEFORE JSON serialization, preserving all 40 digits.
create function public.wallet_snapshot(current_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'me', current_id,
    'treasury', case when exists(select 1 from public.wallets where id = current_id and is_admin)
      then (select balance::text from public.treasury where id = true) else null end,
    'wallets', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'full_name', w.full_name,
      'balance', w.balance::text, 'is_admin', w.is_admin, 'color', w.color, 'created_at', w.created_at)
      order by w.created_at, w.id) from public.wallets w), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'type', a.type,
      'actor_id', a.actor_id, 'target_id', a.target_id, 'amount', a.amount::text,
      'text', a.text, 'created_at', a.created_at) order by a.created_at desc, a.id desc)
      from (select * from public.activity order by created_at desc, id desc limit 60) a), '[]'::jsonb)
  ) where exists(select 1 from public.wallets where id = current_id);
$$;

revoke all on function public.guard_wallet_identity() from public, anon, authenticated, service_role;
revoke all on function public.consume_login_attempt(text) from public, anon, authenticated, service_role;
revoke all on function public.register_wallet(text,text,text,text) from public, anon, authenticated, service_role;
revoke all on function public.release_from_treasury(uuid,numeric) from public, anon, authenticated, service_role;
revoke all on function public.send_units(uuid,uuid,numeric) from public, anon, authenticated, service_role;
revoke all on function public.wallet_snapshot(uuid) from public, anon, authenticated, service_role;
grant execute on function public.consume_login_attempt(text), public.register_wallet(text,text,text,text),
  public.release_from_treasury(uuid,numeric), public.send_units(uuid,uuid,numeric), public.wallet_snapshot(uuid) to service_role;
commit;
