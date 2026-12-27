create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  title text not null unique check (length(trim(title)) between 1 and 160),
  sort_order integer not null default 0,
  is_open boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.vocabulary (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  item_code text not null check (length(trim(item_code)) > 0),
  word text not null check (length(trim(word)) > 0),
  meaning_vi text[] not null check (cardinality(meaning_vi)>0),
  pos text, definition_en text, example text, ipa text,
  aliases_en text[] not null default '{}',
  revision integer not null default 1,
  unique (lesson_id,item_code)
);
alter table public.admin_users enable row level security;
alter table public.lessons enable row level security;
alter table public.vocabulary enable row level security;
revoke all on public.admin_users,public.lessons,public.vocabulary from public,anon,authenticated;
grant select on public.lessons,public.vocabulary to anon,authenticated;
grant select on public.admin_users to authenticated;
grant insert,update,delete on public.lessons,public.vocabulary to authenticated;
create policy own_membership on public.admin_users for select to authenticated
  using (user_id=(select auth.uid()));
create policy catalog on public.lessons for select to anon,authenticated using (true);
create policy opened_only on public.vocabulary for select to anon,authenticated
  using (exists(select 1 from public.lessons l where l.id=lesson_id and l.is_open));
create policy manage_lessons on public.lessons for all to authenticated
  using (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())));
create policy manage_words on public.vocabulary for all to authenticated
  using (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admin_users a where a.user_id=(select auth.uid())));

-- One atomic call per sheet. Only new lessons here. Never replace an existing lesson silently.
create function public.import_new_lesson(p_title text, p_rows jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare new_id uuid;
begin
  if not exists(select 1 from public.admin_users a where a.user_id=auth.uid()) then
    raise exception 'Admin required' using errcode='42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then
    raise exception 'Invalid sheet';
  end if;
  insert into public.lessons(title) values (trim(p_title)) returning id into new_id;
  insert into public.vocabulary(lesson_id,item_code,word,meaning_vi,pos,definition_en,example,ipa,aliases_en)
  select new_id,t.item_code,t.word,t.meaning_vi,t.pos,t.definition_en,t.example,t.ipa,coalesce(t.aliases_en,'{}')
    from jsonb_to_recordset(p_rows) as t(item_code text,word text,meaning_vi text[],pos text,definition_en text,example text,ipa text,aliases_en text[]);
  return new_id;
end;
$$;
revoke all on function public.import_new_lesson(text,jsonb) from public,anon;
grant execute on function public.import_new_lesson(text,jsonb) to authenticated;
