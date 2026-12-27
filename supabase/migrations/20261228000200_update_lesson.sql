-- All mutations through the editor touch the parent row. Serialize competing
-- edits and reject an outdated preview before changing any vocabulary.
create function public.stamp_lesson() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;
revoke all on function public.stamp_lesson() from public, anon, authenticated;
create trigger lesson_change before update on public.lessons
for each row execute function public.stamp_lesson();

alter table public.vocabulary add constraint valid_meanings
  check (array_ndims(meaning_vi) = 1 and array_position(meaning_vi,null) is null
    and not ('' = any(meaning_vi)));

create function public.update_lesson(
  p_id uuid, p_version timestamptz, p_rows jsonb, p_remove integer, p_publish boolean
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  lesson public.lessons%rowtype;
  removed integer;
begin
  if not exists(select from public.admin_users where user_id = auth.uid()) then
    raise exception 'Admin required' using errcode='42501';
  end if;
  select * into lesson from public.lessons where id=p_id for update;
  if not found or lesson.updated_at is distinct from p_version then
    raise exception 'Stale preview' using errcode='40001';
  end if;
  if lesson.is_open and p_publish is not true then
    raise exception 'Confirm publishing changes';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then
    raise exception 'Invalid sheet';
  end if;

  delete from public.vocabulary v where lesson_id=p_id and not exists (
    select from jsonb_array_elements(p_rows) x where x->>'item_code'=v.item_code
  );
  get diagnostics removed = row_count;
  if removed is distinct from p_remove then
    raise exception 'Unexpected removals';
  end if;

  insert into public.vocabulary as v (lesson_id,item_code,word,meaning_vi,pos,definition_en,example,ipa,aliases_en)
  select p_id,t.item_code,t.word,t.meaning_vi,t.pos,t.definition_en,t.example,t.ipa,coalesce(t.aliases_en,'{}')
    from jsonb_to_recordset(p_rows) as t(item_code text,word text,meaning_vi text[],pos text,definition_en text,example text,ipa text,aliases_en text[])
  on conflict (lesson_id,item_code) do update set
    word=excluded.word, meaning_vi=excluded.meaning_vi, pos=excluded.pos,
    definition_en=excluded.definition_en, example=excluded.example,
    ipa=excluded.ipa, aliases_en=excluded.aliases_en,
    revision=v.revision + case when
      (lower(trim(v.word)),v.meaning_vi,v.aliases_en)
      is distinct from (lower(trim(excluded.word)),excluded.meaning_vi,excluded.aliases_en)
      then 1 else 0 end;
  update public.lessons set updated_at=clock_timestamp() where id=p_id;
  return p_id;
end;
$$;
revoke all on function public.update_lesson(uuid,timestamptz,jsonb,integer,boolean) from public,anon;
grant execute on function public.update_lesson(uuid,timestamptz,jsonb,integer,boolean) to authenticated;
