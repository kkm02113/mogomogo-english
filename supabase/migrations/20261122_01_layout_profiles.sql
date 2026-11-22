-- W11. Apply in staging before production.
create table public.layout_profiles (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  family text not null check (family in ('mock', 'worksheet')),
  profile jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index layout_profiles_active_owner on public.layout_profiles (owner_id, updated_at desc)
  where deleted_at is null;

alter table public.layout_profiles enable row level security;
revoke all on table public.layout_profiles from public, anon, authenticated;
grant select on table public.layout_profiles to authenticated;

create policy "read own active layout profiles" on public.layout_profiles
  for select to authenticated
  using (owner_id = (select auth.uid()) and deleted_at is null);

-- The RPC can also be called directly by an authenticated client. Keep the
-- persisted field paths and string values closed at this boundary as well.
create function public.layout_profile_rules_only(p_profile jsonb)
returns boolean
language sql immutable
set search_path = pg_catalog, pg_temp
as $$
  with recursive nodes(path, value, valid_key) as (
    select array[]::text[], p_profile, true
    union all
    select nodes.path || part.key, part.value,
      nodes.valid_key and (nodes.path = array['confidence'] or position('.' in part.key) = 0)
    from nodes
    cross join lateral (
      select field.key, field.value
      from jsonb_each(case when jsonb_typeof(nodes.value) = 'object' then nodes.value else '{}'::jsonb end) field
      union all
      select '*', entry.value
      from jsonb_array_elements(case when jsonb_typeof(nodes.value) = 'array' then nodes.value else '[]'::jsonb end) entry
    ) part
  )
  select coalesce(
    jsonb_typeof(p_profile) = 'object'
    and p_profile ?& array['version','family','page','columns','header','footer','studentBox',
      'type','question','choices','points','groupHeader','gloss','boxes','confidence','source','metrics']
    and p_profile->'version' = '1'::jsonb
    and p_profile->>'family' in ('mock','worksheet')
    and octet_length(p_profile::text) <= 24000
    and not exists (
      select 1 from (
        select array_to_string(path, '.') as key, jsonb_typeof(value) as kind,
          value #>> '{}' as token, value, valid_key from nodes
      ) field
      where not valid_key or not coalesce(case kind
        when 'object' then case key
          when '' then true
          when 'page' then value ?& array['widthMm','heightMm','margin']
          when 'page.margin' then value ?& array['left','right','top','bottom']
          when 'columns' then value ?& array['count','gapMm','divider']
          when 'columns.divider' then value ?& array['show','widthPt']
          when 'header' then value ?& array['lines','rule']
          when 'header.lines.*' then value ?& array['align','template','sizePt']
          when 'footer' then value ?& array['pageNumber','align','sizePt']
          when 'studentBox' then value ?& array['show','fields']
          when 'type' then value ?& array['body','stem','number']
          when 'type.body' then value ?& array['family','sizePt','leading']
          when 'type.stem' then value ?& array['sizePt','bold']
          when 'type.number' then value ?& array['format','bold','sizePt']
          when 'question' then value ?& array['gapMm','keepGroupOnPage']
          when 'choices' then value ?& array['marker','inlineMaxChars']
          when 'points' then value ?& array['format','position']
          when 'groupHeader' then value ? 'boxed'
          when 'gloss' then value ?& array['align','sizePt']
          when 'boxes' then value ?& array['givenSentence','summary']
          when 'source' then value ?& array['kind','pages','analyzedAt']
          when 'metrics' then value ?& array['answerKeyColumns','bodyIndentMm','underlineWidthPt',
            'blankWidthPt','blankLengthMm','boxInsetMm','boxStrokePt','answerLineMm',
            'headerLineHeightRatio','headerGapMm','footerGapMm','paragraphGapMm',
            'choiceGapMm','studentBoxHeightMm']
          else key = 'confidence'
        end
        when 'array' then case key
          when 'header.lines' then jsonb_array_length(value) <= 8
          when 'studentBox.fields' then jsonb_array_length(value) <= 3 and
            (select count(distinct entry) from jsonb_array_elements(value) entry) = jsonb_array_length(value)
          else false
        end
        when 'boolean' then key in ('columns.divider.show','header.rule','studentBox.show',
          'type.stem.bold','type.number.bold','question.keepGroupOnPage','groupHeader.boxed',
          'boxes.givenSentence','boxes.summary')
        when 'number' then key in (
          'version','page.widthMm','page.heightMm','page.margin.left','page.margin.right',
          'page.margin.top','page.margin.bottom','columns.count','columns.gapMm',
          'columns.divider.widthPt','header.lines.*.sizePt','footer.sizePt','type.body.sizePt',
          'type.body.leading','type.stem.sizePt','type.number.sizePt','question.gapMm',
          'choices.inlineMaxChars','gloss.sizePt','source.pages',
          'metrics.answerKeyColumns','metrics.bodyIndentMm','metrics.underlineWidthPt',
          'metrics.blankWidthPt','metrics.blankLengthMm','metrics.boxInsetMm','metrics.boxStrokePt',
          'metrics.answerLineMm','metrics.headerLineHeightRatio','metrics.headerGapMm',
          'metrics.footerGapMm','metrics.paragraphGapMm','metrics.choiceGapMm','metrics.studentBoxHeightMm',
          'confidence.page.widthMm','confidence.page.heightMm','confidence.page.margin.left',
          'confidence.page.margin.right','confidence.page.margin.top','confidence.page.margin.bottom',
          'confidence.columns.count','confidence.columns.gapMm','confidence.columns.divider.show',
          'confidence.columns.divider.widthPt','confidence.header.lines','confidence.header.rule',
          'confidence.footer','confidence.studentBox','confidence.type.body.family',
          'confidence.type.body.sizePt','confidence.type.body.leading','confidence.type.stem.sizePt',
          'confidence.type.stem.bold','confidence.type.number.format','confidence.type.number.bold',
          'confidence.type.number.sizePt','confidence.question.gapMm','confidence.question.keepGroupOnPage',
          'confidence.choices.marker','confidence.choices.inlineMaxChars','confidence.points.format',
          'confidence.groupHeader.boxed','confidence.gloss.align','confidence.gloss.sizePt',
          'confidence.boxes.givenSentence','confidence.boxes.summary','confidence.metrics') and
          case
            when key like 'confidence.%' then token::numeric between 0 and 1
            when key = 'columns.count' then token::numeric in (1, 2)
            when key = 'metrics.headerLineHeightRatio' then token::numeric between 1.2 and 3
            when key = 'metrics.answerKeyColumns'
              then token::numeric between 1 and 10 and trunc(token::numeric) = token::numeric
            when key in ('source.pages','choices.inlineMaxChars')
              then token::numeric >= 0 and token::numeric <= (case when key = 'source.pages' then 10000 else 1000 end)
                and trunc(token::numeric) = token::numeric
            when key like '%Pt' or key = 'type.body.leading' then token::numeric > 0 and token::numeric <= 100
            when key in ('page.widthMm','page.heightMm','metrics.blankLengthMm','metrics.answerLineMm','metrics.studentBoxHeightMm')
              then token::numeric > 0 and token::numeric <= 1000
            else token::numeric between 0 and 1000
          end
        when 'string' then case key
          when 'family' then token in ('mock','worksheet')
          when 'header.lines.*.template' then token in ('{제목}','{학원명}','{과목}','{쪽}',
            '{학원명}  {학년}학년 {과목}  {회차}회','{학원명} {학년}학년 {과목} {회차}회')
          when 'footer.pageNumber' then token in ('n','n/total','- n -','none')
          when 'studentBox.fields.*' then token in ('class','number','name')
          when 'type.body.family' then token in ('serif','sans')
          when 'type.number.format' then token in ('n.','n)','[n]')
          when 'choices.marker' then token in ('circled','paren','alpha')
          when 'points.format' then token in ('[n점]','(n점)','none')
          when 'points.position' then token = 'stem-end'
          when 'source.kind' then token in ('text-pdf','scan-pdf','photo')
          when 'source.analyzedAt' then length(token) <= 30 and token ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,9})?Z$'
          when 'gloss.align' then token in ('left','right')
          else key in ('header.lines.*.align','footer.align') and token in ('left','center','right')
        end
        else false
      end, false)
    ), false
  );
$$;

create function public.layout_profile_geometry_ok(p_profile jsonb)
returns boolean
language sql immutable
set search_path = pg_catalog, pg_temp
as $$
  with layout as (
    select
      ((p_profile #>> '{page,widthMm}')::numeric - (p_profile #>> '{page,margin,left}')::numeric
        - (p_profile #>> '{page,margin,right}')::numeric
        - ((p_profile #>> '{columns,count}')::numeric - 1) * (p_profile #>> '{columns,gapMm}')::numeric)
        / (p_profile #>> '{columns,count}')::numeric as column_width,
      (p_profile #>> '{page,margin,top}')::numeric as top_margin,
      (p_profile #>> '{page,margin,bottom}')::numeric as bottom_margin,
      (p_profile #>> '{page,heightMm}')::numeric as page_height,
      (p_profile #>> '{type,body,sizePt}')::numeric as body_size,
      (p_profile #>> '{studentBox,show}')::boolean as student_box
  )
  select (p_profile #>> '{source,analyzedAt}')::timestamptz is not null
    and column_width >= 30 and page_height - top_margin - bottom_margin >= 50
    and body_size <= (p_profile #>> '{type,body,leading}')::numeric
    and (p_profile #>> '{metrics,bodyIndentMm}')::numeric < column_width
    and (p_profile #>> '{metrics,boxInsetMm}')::numeric * 2 < column_width
    and (p_profile #>> '{metrics,blankLengthMm}')::numeric <= column_width
    and top_margin >= (
      (select coalesce(sum((line->>'sizePt')::numeric), 0) from jsonb_array_elements(p_profile #> '{header,lines}') line)
      * (p_profile #>> '{metrics,headerLineHeightRatio}')::numeric * 25.4 / 72
      + case when (p_profile #>> '{header,rule}')::boolean then
        (greatest(coalesce((p_profile #>> '{header,lines,-1,sizePt}')::numeric, 0),
          case when student_box then body_size else 0 end) * 0.2
          + (p_profile #>> '{metrics,boxStrokePt}')::numeric / 2) * 25.4 / 72
        else 0 end
      + (p_profile #>> '{metrics,headerGapMm}')::numeric
      + case when student_box then (p_profile #>> '{metrics,studentBoxHeightMm}')::numeric else 0 end
    )
    and bottom_margin >= case when p_profile #>> '{footer,pageNumber}' = 'none' then 0 else
      (p_profile #>> '{footer,sizePt}')::numeric * 25.4 / 72
      + (p_profile #>> '{metrics,footerGapMm}')::numeric end
  from layout;
$$;

revoke all on function public.layout_profile_rules_only(jsonb) from public, anon, authenticated;
revoke all on function public.layout_profile_geometry_ok(jsonb) from public, anon, authenticated;

create function public.save_layout_profile(p_id uuid, p_name text, p_profile jsonb)
returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(p_name, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  if p_id is null or v_name is null or char_length(v_name) not between 1 and 60
    or v_name ~* '교육청|평가원|전국[[:space:]]*연합[[:space:]]*학력[[:space:]]*평가|EBSi|한국교육방송공사'
    or not public.layout_profile_rules_only(p_profile) then
    raise exception 'invalid layout profile';
  end if;

  if not coalesce(public.layout_profile_geometry_ok(p_profile), false)
    then raise exception 'invalid layout profile'; end if;

  perform pg_advisory_xact_lock(hashtextextended('layout:' || v_uid::text, 0));
  if not exists (
    select 1 from public.layout_profiles where id = p_id and owner_id = v_uid and deleted_at is null
  ) and (
    select count(*) from public.layout_profiles where owner_id = v_uid and deleted_at is null
  ) >= 20 then raise exception 'layout quota exceeded'; end if;

  insert into public.layout_profiles(id, owner_id, name, family, profile)
  values (p_id, v_uid, v_name, p_profile->>'family', p_profile)
  on conflict (id) do update
    set name = excluded.name, family = excluded.family, profile = excluded.profile, updated_at = now()
    where layout_profiles.owner_id = v_uid and layout_profiles.deleted_at is null;
  if not found then raise exception 'layout id unavailable'; end if;
  return true;
end;
$$;

create function public.remove_layout_profile(p_id uuid)
returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('layout:' || v_uid::text, 0));
  update public.layout_profiles set deleted_at = now(), updated_at = now()
    where id = p_id and owner_id = v_uid and deleted_at is null;
  return found;
end;
$$;

revoke all on function public.save_layout_profile(uuid,text,jsonb) from public, anon;
revoke all on function public.remove_layout_profile(uuid) from public, anon;
grant execute on function public.save_layout_profile(uuid,text,jsonb) to authenticated;
grant execute on function public.remove_layout_profile(uuid) to authenticated;
