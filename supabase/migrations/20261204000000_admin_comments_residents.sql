-- 관리자 화면 보강 (test.md T-ADMIN-INFO-05~08)
-- 1) 동네이야기·사장님 소식에 달린 댓글 목록. 작성자 id는 내보내지 않는다(작성자는 사유를 남기고
--    admin_reveal_community_comment_author 로만 확인).
-- 2) 주민 목록에 "가게 등록 의사"(profiles.wants_store)를 더한다. 돌려주는 열이 바뀌므로 지우고 다시 만든다.

drop function if exists admin_list_community_comments(int);
create function admin_list_community_comments(p_limit int default 100)
returns table (id uuid, post_kind text, post_id uuid, post_body text, store_id uuid, store_name text,
               name text, role text, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id,
         case when c.store_post_id is not null then 'store' else 'story' end,
         coalesce(c.post_id, c.store_post_id),
         left(coalesce(p.body, sp.body, ''), 40),
         s.id, s.name,
         case c.role when 'resident' then coalesce('익명' || c.anon_no, '익명')
                     when 'writer' then '글쓴이'
                     else c.anon_name end,
         c.role, c.body, c.created_at
    from community_comments c
    left join community_posts p on p.id = c.post_id
    left join store_posts sp on sp.id = c.store_post_id
    left join stores s on s.id = sp.store_id
   where c.deleted_at is null and okc_is_admin() and not okc_is_anonymous()
   order by c.created_at desc
   limit greatest(1, least(p_limit, 200))
$$;
revoke execute on function admin_list_community_comments(int) from public, anon;
grant execute on function admin_list_community_comments(int) to authenticated, service_role;

drop function if exists admin_list_residents();
create function admin_list_residents()
returns table (user_id uuid, name text, nickname text, area text, phone text, registered_at timestamptz,
               store_name text, wants_store boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.nickname, p.area, p.phone, p.registered_at,
         (select s.name from store_members m join stores s on s.id = m.store_id where m.user_id = p.id order by m.created_at desc limit 1),
         coalesce(p.wants_store, false)
    from profiles p
   where okc_is_admin() and not okc_is_anonymous() and p.registered_at is not null
   order by p.registered_at desc
$$;
revoke execute on function admin_list_residents() from public, anon;
grant execute on function admin_list_residents() to authenticated, service_role;
