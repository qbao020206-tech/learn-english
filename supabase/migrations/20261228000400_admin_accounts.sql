alter table public.admin_users
  add column is_super_admin boolean not null default false;
create unique index only_one_super_admin on public.admin_users (is_super_admin)
  where is_super_admin;

-- Only server-created Auth users with a private app_metadata marker can be managed.
-- Membership itself is the source of truth for every lesson policy and import RPC.
create function public.managed_accounts(p_id uuid default null, p_enabled boolean default null)
returns table(id uuid, email text, display_name text, enabled boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if p_enabled is not null then
    perform 1 from auth.users u
      where u.id = p_id and u.raw_app_meta_data->>'learn_english_admin' = 'true'
      for update;
    if not found or exists (select 1 from public.admin_users a
      where a.user_id = p_id and a.is_super_admin) then
      raise exception 'Unknown account' using errcode = '42501';
    end if;
    if p_enabled then
      insert into public.admin_users (user_id) values (p_id) on conflict do nothing;
    else
      delete from public.admin_users a where a.user_id = p_id and not a.is_super_admin;
    end if;
  end if;

  return query
    select u.id, u.email::text, u.raw_app_meta_data->>'learn_english_name', a.user_id is not null
    from auth.users u left join public.admin_users a on a.user_id = u.id
    where u.raw_app_meta_data->>'learn_english_admin' = 'true'
      and not coalesce(a.is_super_admin, false)
      and (p_id is null or p_id = u.id)
    order by u.email;
end;
$$;
revoke all on function public.managed_accounts(uuid,boolean) from public,anon,authenticated;
grant execute on function public.managed_accounts(uuid,boolean) to service_role;
grant select on public.admin_users to service_role;
