-- DESTRUCTIVE. Database owner only. Never expose this through an API or grant to service_role.
begin;
truncate table public.activity, public.login_attempts, public.wallets, public.treasury;
insert into public.treasury (id, balance, admin_wallet_id) values (true, 39000000000000000000005, null);
commit;
