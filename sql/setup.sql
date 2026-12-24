-- Quotation maker: tables, security and functions. Every name starts with qm_ so nothing else is touched.
-- Run once in Supabase > SQL Editor. Safe to run again.

create table if not exists qm_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email   text,
  role    text not null default 'staff' check (role in ('owner','staff'))
);

create table if not exists qm_quotes (
  id         uuid primary key,
  no         text not null unique,
  customer   text not null,
  total      numeric(14,2) not null default 0,
  stage      text not null default 'Quoted',
  stage_at   timestamptz not null default now(),
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists qm_quotes_created on qm_quotes(created_at desc);

create table if not exists qm_moves (
  id         uuid primary key default gen_random_uuid(),
  quote_id   uuid not null references qm_quotes(id) on delete cascade,
  from_stage text,
  to_stage   text not null,
  note       text,
  details    jsonb not null default '{}'::jsonb,
  by_email   text,
  moved_at   timestamptz not null default now()
);
create index if not exists qm_moves_quote on qm_moves(quote_id, moved_at);

-- price list, business profiles and app settings
create table if not exists qm_docs (
  kind text not null check (kind in ('item','profile','setting')),
  id   text not null,
  data jsonb not null,
  primary key (kind, id)
);

create or replace function qm_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.qm_users where user_id = (select auth.uid()) $$;

alter table qm_users  enable row level security;
alter table qm_quotes enable row level security;
alter table qm_moves  enable row level security;
alter table qm_docs   enable row level security;

drop policy if exists qm_users_me on qm_users;
create policy qm_users_me on qm_users for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists qm_quotes_read on qm_quotes;
create policy qm_quotes_read on qm_quotes for select to authenticated using ((select qm_role()) is not null);
drop policy if exists qm_quotes_delete on qm_quotes;
create policy qm_quotes_delete on qm_quotes for delete to authenticated using ((select qm_role()) = 'owner');
drop policy if exists qm_moves_read on qm_moves;
create policy qm_moves_read on qm_moves for select to authenticated using ((select qm_role()) is not null);
drop policy if exists qm_docs_read on qm_docs;
create policy qm_docs_read on qm_docs for select to authenticated using ((select qm_role()) is not null);
drop policy if exists qm_docs_insert on qm_docs;
create policy qm_docs_insert on qm_docs for insert to authenticated with check ((select qm_role()) = 'owner');
drop policy if exists qm_docs_update on qm_docs;
create policy qm_docs_update on qm_docs for update to authenticated using ((select qm_role()) = 'owner') with check ((select qm_role()) = 'owner');
drop policy if exists qm_docs_delete on qm_docs;
create policy qm_docs_delete on qm_docs for delete to authenticated using ((select qm_role()) = 'owner');

revoke all on qm_users, qm_quotes, qm_moves, qm_docs from anon, authenticated;
grant select on qm_users, qm_moves to authenticated;
grant select, delete on qm_quotes to authenticated;
grant select, insert, update, delete on qm_docs to authenticated;

-- save a quotation; a new one also gets its first history line
create or replace function qm_save(p_id uuid, p_no text, p_customer text, p_total numeric, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_new boolean;
begin
  if public.qm_role() is null then raise exception 'Not allowed'; end if;
  if coalesce(trim(p_no),'') = '' or coalesce(trim(p_customer),'') = '' then raise exception 'Number and customer are needed'; end if;
  insert into public.qm_quotes(id, no, customer, total, data) values (p_id, trim(p_no), trim(p_customer), p_total, p_data)
  on conflict (id) do update set no = excluded.no, customer = excluded.customer, total = excluded.total, data = excluded.data, updated_at = now()
  returning (xmax = 0) into v_new;
  if v_new then
    insert into public.qm_moves(quote_id, from_stage, to_stage, by_email) values (p_id, null, 'Quoted', auth.jwt()->>'email');
  end if;
end $$;

-- move a quotation; p_from guards against two people moving it at once
create or replace function qm_move(p_id uuid, p_from text, p_to text, p_note text, p_details jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_stage text;
begin
  if public.qm_role() is null then raise exception 'Not allowed'; end if;
  if coalesce(trim(p_to),'') = '' then raise exception 'Choose a stage'; end if;
  select stage into v_stage from public.qm_quotes where id = p_id for update;
  if not found then raise exception 'This quotation was deleted'; end if;
  if v_stage <> p_from then raise exception 'Someone already moved this to %. Refresh and try again.', v_stage; end if;
  if v_stage = p_to then return; end if;
  update public.qm_quotes set stage = p_to, stage_at = now(), updated_at = now() where id = p_id;
  insert into public.qm_moves(quote_id, from_stage, to_stage, note, details, by_email)
  values (p_id, v_stage, p_to, nullif(trim(p_note),''), coalesce(p_details,'{}'::jsonb), auth.jwt()->>'email');
end $$;

revoke all on function qm_role(), qm_save(uuid,text,text,numeric,jsonb), qm_move(uuid,text,text,text,jsonb) from public, anon;
grant execute on function qm_role(), qm_save(uuid,text,text,numeric,jsonb), qm_move(uuid,text,text,text,jsonb) to authenticated;

-- who can open the app: add one line per login (create the login first in Authentication > Users)
insert into qm_users(user_id, email, role)
select id, email, 'owner' from auth.users where email = 'owner@gfpl.com'
on conflict (user_id) do nothing;
