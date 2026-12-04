-- 관리자: 동네이야기 댓글 목록·작성자 확인, 주민의 가게 등록 의사 (test.md T-ADMIN-INFO-05~08)
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'writer@test.local', '{"nickname":"카카오글쓴이"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'admin@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d3', 'neighbor@test.local', '{"nickname":"카카오이웃"}');
insert into profiles (id, display_name, area, phone, registered_at, wants_store) values
  ('00000000-0000-0000-0000-0000000000d1', '김글쓴', '옥천읍', '01011110000', now(), false),
  ('00000000-0000-0000-0000-0000000000d3', '이이웃', '이원면', '01022220000', now(), true);
insert into profiles (id, role) values ('00000000-0000-0000-0000-0000000000d2', 'admin');
insert into community_posts (id, author_id, anon_name, body) values ('00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000d1', '익명1', '댓글 확인용 글');
insert into community_comments (id, post_id, author_id, anon_name, body, anon_no, role) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000d3', '익명', '이웃 댓글', 1, 'resident'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000d1', '익명', '글쓴이 댓글', null, 'writer');
insert into community_comments (id, post_id, author_id, anon_name, body, anon_no, role, deleted_at) values
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000d3', '익명', '지운 댓글', 1, 'resident', now());

-- 관리자가 아니면 비어 있다
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from admin_list_community_comments()), 0, 'T-ADMIN-INFO-05 관리자가 아니면 댓글 목록이 비어 있음');
select is((select count(*)::int from admin_list_residents()), 0, 'T-ADMIN-INFO-08 관리자가 아니면 주민 목록이 비어 있음');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}';
select is((select string_agg(name || ':' || body, ',' order by body) from admin_list_community_comments() where post_id = '00000000-0000-0000-0000-0000000000d9'),
          '글쓴이:글쓴이 댓글,익명1:이웃 댓글', 'T-ADMIN-INFO-05 지운 댓글은 빼고, 익명 번호·글쓴이로 보임');
select is((select post_kind || '/' || post_body from admin_list_community_comments() where id = '00000000-0000-0000-0000-0000000000e1'),
          'story/댓글 확인용 글', 'T-ADMIN-INFO-05 어느 글의 댓글인지 보임');
select ok(not exists (select 1 from information_schema.parameters where specific_schema = 'public'
                        and specific_name like 'admin_list_community_comments%' and parameter_name = 'author_id'),
          'T-ADMIN-INFO-06 댓글 목록에 작성자 id가 없음');
select throws_ok($$ select admin_reveal_community_comment_author('00000000-0000-0000-0000-0000000000e1', '') $$, 'P0001', 'REASON_REQUIRED', 'T-ADMIN-INFO-07 사유 없이는 댓글 작성자를 확인할 수 없음');
select is((select (j ->> 'nickname') || '/' || (j ->> 'name') from admin_reveal_community_comment_author('00000000-0000-0000-0000-0000000000e1', '신고 확인') j),
          '카카오이웃/이이웃', 'T-ADMIN-INFO-07 사유를 남기면 댓글 작성자가 보임');
select is((select count(*)::int from community_author_views where comment_id = '00000000-0000-0000-0000-0000000000e1' and reason = '신고 확인'), 1, 'T-ADMIN-INFO-07 확인 기록이 남음');
select is((select string_agg(name || ':' || wants_store::text, ',' order by name) from admin_list_residents()
            where user_id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d3')),
          '김글쓴:false,이이웃:true', 'T-ADMIN-INFO-08 주민 목록에 가게 등록 의사가 보임');

select * from finish();
rollback;
