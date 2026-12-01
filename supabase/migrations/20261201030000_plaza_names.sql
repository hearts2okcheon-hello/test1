-- 동네 이야기: 익명 표기를 줄이고(익명 · 익명1 · 익명2 …), 사장님 글에 가게 사진을 함께 준다 (ADR-037, 2026-12-01 팀 요청)
--   1. 주민 글은 닉네임이 아니라 모두 "익명"으로 보인다 (에브리타임처럼). 글쓴이가 그 글에 단 댓글은 화면에서 "익명(글쓴이)".
--      예전에 올린 글(그때는 닉네임이나 "익명의 오소리 NNN"으로 적었다)도 읽을 때 "익명"으로 준다. 자료는 고치지 않는다.
--   2. 댓글의 익명 이름은 글마다 "익명1, 익명2 …". 번호 규칙은 그대로다 (처음 댓글을 단 순서, 같은 글에서는 같은 번호).
--      이름은 읽을 때 번호(anon_no)로 만든다. 이미 달린 댓글의 자료는 고치지 않는다.
--   3. 사장님 글에는 가게 사진(가게 프로필 사진, 없으면 가게 사진 첫 장)을 함께 준다.
-- 표와 칸은 바꾸지 않는다. 작성자 id 는 여전히 어떤 응답에도 나가지 않는다.

-- 주민 글 쓰기: 글쓴이 이름은 늘 "익명" (나머지는 그대로)
create or replace function post_community(p_body text, p_title text default null, p_image_url text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(p_body);
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_id uuid;
begin
  if auth.uid() is null or okc_is_anonymous() then
    raise exception 'LOGIN_REQUIRED';
  end if;
  if v_body is null or v_body = '' then
    raise exception 'INVALID_BODY';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'TEXT_TOO_LONG';
  end if;
  if char_length(v_title) > 60 then
    raise exception 'TITLE_TOO_LONG';
  end if;
  perform _okc_check_story_image(p_image_url);
  if exists (select 1 from community_posts where author_id = auth.uid() and created_at > now() - interval '30 seconds')
     or (select count(*) from community_posts where author_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'COMMENT_TOO_FAST';
  end if;
  insert into community_posts (author_id, anon_name, title, body, image_url)
  values (auth.uid(), '익명', v_title, v_body, p_image_url)
  returning id into v_id;
  return v_id;
end;
$$;

-- 댓글 쓰기: 익명 이름만 "익명N"으로 (번호를 매기는 방법은 그대로)
create or replace function post_plaza_comment(p_kind text, p_post_id uuid, p_body text, p_parent_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(p_body);
  v_author uuid;
  v_store uuid;
  v_store_name text;
  v_parent community_comments;
  v_parent_id uuid;
  v_role text := 'resident';
  v_name text;
  v_no int;
  v_id uuid;
begin
  if auth.uid() is null or okc_is_anonymous() then
    raise exception 'LOGIN_REQUIRED';
  end if;
  if p_kind = 'story' then
    select p.author_id into v_author from community_posts p where p.id = p_post_id and p.deleted_at is null;
  elsif p_kind = 'store' then
    select sp.store_id, s.name into v_store, v_store_name
      from store_posts sp join stores s on s.id = sp.store_id
     where sp.id = p_post_id and sp.deleted_at is null;
  end if;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_body is null or v_body = '' then
    raise exception 'INVALID_BODY';
  end if;
  if char_length(v_body) > 200 then
    raise exception 'TEXT_TOO_LONG';
  end if;
  if exists (select 1 from community_comments where author_id = auth.uid() and created_at > now() - interval '15 seconds')
     or (select count(*) from community_comments where author_id = auth.uid() and created_at > now() - interval '1 day') >= 50 then
    raise exception 'COMMENT_TOO_FAST';
  end if;

  if p_parent_id is not null then
    select * into v_parent from community_comments c where c.id = p_parent_id and c.deleted_at is null;
    if not found
       or (p_kind = 'story' and v_parent.post_id is distinct from p_post_id)
       or (p_kind = 'store' and v_parent.store_post_id is distinct from p_post_id) then
      raise exception 'NOT_FOUND';
    end if;
    v_parent_id := coalesce(v_parent.parent_id, v_parent.id);
  end if;

  if p_kind = 'story' and v_author = auth.uid() then
    v_role := 'writer';
    v_name := '글쓴이';
  elsif p_kind = 'store' and exists (select 1 from store_members m where m.store_id = v_store and m.user_id = auth.uid()) then
    v_role := 'owner';
    v_name := v_store_name;
  else
    -- 글마다 1번부터, 같은 글에서는 같은 번호. 여럿이 동시에 써도 번호가 겹치지 않게 글 하나씩 줄을 세운다
    perform pg_advisory_xact_lock(hashtextextended('okc-comment-no:' || p_post_id::text, 0));
    select n.no into v_no from community_comment_numbers n
     where n.user_id = auth.uid()
       and ((p_kind = 'story' and n.post_id = p_post_id) or (p_kind = 'store' and n.store_post_id = p_post_id));
    if v_no is null then
      select greatest(
               coalesce((select max(n.no) from community_comment_numbers n
                          where (p_kind = 'story' and n.post_id = p_post_id) or (p_kind = 'store' and n.store_post_id = p_post_id)), 0),
               coalesce((select max(c.anon_no) from community_comments c
                          where (p_kind = 'story' and c.post_id = p_post_id) or (p_kind = 'store' and c.store_post_id = p_post_id)), 0)
             ) + 1
        into v_no;
      insert into community_comment_numbers (post_id, store_post_id, user_id, no)
      values (case when p_kind = 'story' then p_post_id end, case when p_kind = 'store' then p_post_id end, auth.uid(), v_no);
    end if;
    v_name := '익명' || v_no;
  end if;

  insert into community_comments (post_id, store_post_id, parent_id, author_id, anon_name, anon_no, role, body)
  values (case when p_kind = 'story' then p_post_id end, case when p_kind = 'store' then p_post_id end,
          v_parent_id, auth.uid(), v_name, v_no, v_role, v_body)
  returning id into v_id;
  return v_id;
end;
$$;

-- 읽는 함수: 돌려주는 칸이 하나 늘어서(author_image) 지우고 다시 만든다
drop function get_plaza_post(text, uuid);
drop function get_plaza_posts(integer);
drop function _okc_plaza_rows(text, uuid, int);

-- author_image: 사장님 글이면 가게 사진 (가게 프로필 사진, 없으면 가게 사진 첫 장, 그것도 없으면 null). 주민 글에는 없다
create function _okc_plaza_rows(p_kind text, p_post_id uuid, p_limit int)
returns table (
  kind text, id uuid, title text, body text, image_url text, author_name text, author_image text,
  store_id uuid, post_kind text, source text, created_at timestamptz, updated_at timestamptz,
  is_mine boolean, like_count int, liked_by_me boolean, comment_count int
)
language sql stable security definer set search_path = public as $$
  select x.kind, x.id, x.title, x.body, x.image_url, x.author_name, x.author_image, x.store_id, x.post_kind, x.source,
         x.created_at, x.updated_at, x.is_mine, x.like_count, x.liked_by_me, x.comment_count
    from (
      select 'story'::text as kind, p.id, p.title, p.body, p.image_url,
             '익명'::text as author_name, null::text as author_image,
             null::uuid as store_id, null::text as post_kind, null::text as source, p.created_at, p.updated_at,
             coalesce(p.author_id = auth.uid(), false) as is_mine,
             (select count(*)::int from community_likes l where l.post_id = p.id) as like_count,
             exists (select 1 from community_likes l where l.post_id = p.id and l.user_id = auth.uid()) as liked_by_me,
             (select count(*)::int from community_comments c where c.post_id = p.id and c.deleted_at is null) as comment_count
        from community_posts p
       where p.deleted_at is null and (p_post_id is null or (p_kind = 'story' and p.id = p_post_id))
      union all
      select 'store'::text, sp.id, null::text, sp.body, sp.image_url, s.name,
             coalesce(s.logo_url, (select ph.url from store_photos ph where ph.store_id = s.id order by ph.sort, ph.created_at limit 1)),
             sp.store_id, sp.kind, sp.source::text, sp.created_at, sp.updated_at,
             exists (select 1 from store_members m where m.store_id = sp.store_id and m.user_id = auth.uid()),
             (select count(*)::int from post_likes l where l.post_id = sp.id),
             exists (select 1 from post_likes l where l.post_id = sp.id and l.user_id = auth.uid()),
             (select count(*)::int from community_comments c where c.store_post_id = sp.id and c.deleted_at is null)
        from store_posts sp join stores s on s.id = sp.store_id
       where sp.deleted_at is null and (p_post_id is null or (p_kind = 'store' and sp.id = p_post_id))
    ) x
   order by x.created_at desc, x.id desc
   limit p_limit
$$;

create function get_plaza_posts(p_limit int default 40)
returns table (
  kind text, id uuid, title text, body text, image_url text, author_name text, author_image text,
  store_id uuid, post_kind text, source text, created_at timestamptz, updated_at timestamptz,
  is_mine boolean, like_count int, liked_by_me boolean, comment_count int
)
language sql stable security definer set search_path = public as $$
  select * from _okc_plaza_rows(null, null, greatest(1, least(coalesce(p_limit, 40), 60)))
$$;

-- 글 하나와 그 댓글. 댓글 이름: 익명은 번호로 "익명N", 글쓴이는 "글쓴이", 그 가게 사장님은 가게 이름
create function get_plaza_post(p_kind text, p_post_id uuid)
returns table (
  kind text, id uuid, title text, body text, image_url text, author_name text, author_image text,
  store_id uuid, post_kind text, source text, created_at timestamptz, updated_at timestamptz,
  is_mine boolean, like_count int, liked_by_me boolean, comment_count int, comments jsonb
)
language sql stable security definer set search_path = public as $$
  select r.kind, r.id, r.title, r.body, r.image_url, r.author_name, r.author_image, r.store_id, r.post_kind, r.source,
         r.created_at, r.updated_at, r.is_mine, r.like_count, r.liked_by_me, r.comment_count,
         coalesce((
           select jsonb_agg(y.j order by y.created_at, y.id) from (
             select c.created_at, c.id, jsonb_build_object(
                      'id', c.id, 'parent_id', c.parent_id,
                      'name', case c.role when 'resident' then coalesce('익명' || c.anon_no, '익명')
                                          when 'writer' then '글쓴이'
                                          else c.anon_name end,
                      'role', c.role,
                      'body', case when c.deleted_at is null then c.body end,
                      'deleted', c.deleted_at is not null,
                      'created_at', c.created_at,
                      'is_mine', coalesce(c.author_id = auth.uid(), false),
                      'like_count', (select count(*)::int from community_comment_likes k where k.comment_id = c.id),
                      'liked_by_me', exists (select 1 from community_comment_likes k where k.comment_id = c.id and k.user_id = auth.uid())) as j
               from community_comments c
              where ((r.kind = 'story' and c.post_id = r.id) or (r.kind = 'store' and c.store_post_id = r.id))
                and (c.deleted_at is null
                     or exists (select 1 from community_comments x where x.parent_id = c.id and x.deleted_at is null))
              order by c.created_at, c.id
              limit 300) y
         ), '[]'::jsonb)
    from _okc_plaza_rows(p_kind, p_post_id, 1) r
   where p_kind in ('story', 'store') and p_post_id is not null
$$;

-- ── 권한 (다시 만든 함수는 권한도 다시 준다) ─────────────
revoke execute on function _okc_plaza_rows(text, uuid, int) from public, anon, authenticated;
grant execute on function get_plaza_posts(integer) to anon, authenticated, service_role;
grant execute on function get_plaza_post(text, uuid) to anon, authenticated, service_role;
