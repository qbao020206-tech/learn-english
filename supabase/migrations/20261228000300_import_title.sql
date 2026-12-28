-- One transaction for the sheet and its display name. update_lesson
-- checks membership, confirmation and version while holding the row lock.
create function public.import_lesson_revision(
  p_id uuid, p_version timestamptz, p_rows jsonb, p_remove integer,
  p_publish boolean, p_title text
) returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  perform public.update_lesson(p_id, p_version, p_rows, p_remove, p_publish);
  update public.lessons set title = trim(p_title)
    where id = p_id and title is distinct from trim(p_title);
  return p_id;
end;
$$;
revoke all on function public.import_lesson_revision(uuid,timestamptz,jsonb,integer,boolean,text) from public,anon;
grant execute on function public.import_lesson_revision(uuid,timestamptz,jsonb,integer,boolean,text) to authenticated;
