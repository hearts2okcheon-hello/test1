-- 동네 이야기: 제목 · 사진 · 닉네임, 사장님 글 함께, 댓글 답글 · 좋아요 · 글마다 익명 번호 (test.md T-TOWN, ADR-035)
-- 익명 표기는 "익명" · "익명N", 사장님 글에는 가게 사진 (ADR-037)
begin;
create extension if not exists pgtap with schema extensions;
select plan(56);

-- 주민 넷(산책러 · 붕어빵 · 닉네임 없음 · 자동으로 지어 준 닉네임), 사장님 하나, 익명 세션 하나
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000700a1', 'town-r1@test.local'),
  ('00000000-0000-0000-0000-0000000700a2', 'town-r2@test.local'),
  ('00000000-0000-0000-0000-0000000700a3', 'town-r3@test.local'),
  ('00000000-0000-0000-0000-0000000700a4', 'town-r4@test.local'),
  ('00000000-0000-0000-0000-0000000700b1', 'town-o1@test.local');
insert into auth.users (id, is_anonymous) values ('00000000-0000-0000-0000-0000000700c1', true);
insert into profiles (id, nickname) values
  ('00000000-0000-0000-0000-0000000700a1', '산책러'),
  ('00000000-0000-0000-0000-0000000700a2', '붕어빵'),
  ('00000000-0000-0000-0000-0000000700a4', '익명의 오소리 512'),
  ('00000000-0000-0000-0000-0000000700b1', '호떡사장');
insert into stores (id, name) values ('00000000-0000-0000-0000-0000000700e1', '시험호떡');
insert into store_members (store_id, user_id) values ('00000000-0000-0000-0000-0000000700e1', '00000000-0000-0000-0000-0000000700b1');

create temp table ids (k text primary key, id uuid);
grant all on ids to public;

-- 댓글을 쓰고, 이름표(k)로 적어 두고, 올린 시각을 "한 시간 전 + p_min 분"으로 옮긴다 (순서를 정하고, 15초 제한에 걸리지 않게)
create function pg_temp.say(p_k text, p_min int, p_kind text, p_post text, p_body text, p_parent text default null) returns text
language plpgsql as $$
declare
  v_id uuid;
begin
  v_id := post_plaza_comment(p_kind, (select id from ids where k = p_post), p_body, (select id from ids where k = p_parent));
  insert into ids values (p_k, v_id);
  update community_comments set created_at = now() - interval '1 hour' + make_interval(mins => p_min) where id = v_id;
  return (select anon_name from community_comments where id = v_id);
end;
$$;

-- ── 글 ──
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a1","role":"authenticated"}';
insert into ids select 'p1', post_community('  저녁에 걷기 좋은 길을 알려 주세요  ', '  산책길 추천  ');
select is((select author_name from get_plaza_post('story', (select id from ids where k = 'p1'))), '익명', 'T-TOWN-01 주민 글의 글쓴이는 닉네임을 정했어도 익명');
select is((select title || '|' || body from get_plaza_post('story', (select id from ids where k = 'p1'))), '산책길 추천|저녁에 걷기 좋은 길을 알려 주세요', 'T-TOWN-01 제목과 내용의 앞뒤 빈칸을 뗌');
update community_posts set created_at = now() - interval '3 hours' where id = (select id from ids where k = 'p1');

select throws_ok($$ select post_community('내용', repeat('가', 61)) $$, 'P0001', 'TITLE_TOO_LONG', 'T-TOWN-02 제목은 60자까지');
select throws_ok($$ select post_community('내용', null, 'https://x.supabase.co/storage/v1/object/public/store-media/stories/00000000-0000-0000-0000-0000000700a2/a.jpg') $$,
                 'P0001', 'INVALID_PHOTO', 'T-TOWN-02 남의 폴더에 있는 사진은 붙이지 못함');
select throws_ok($$ select post_community('내용', null, 'https://evil.example/a.jpg') $$, 'P0001', 'INVALID_PHOTO', 'T-TOWN-02 바깥 주소의 사진은 붙이지 못함');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a2","role":"authenticated"}';
insert into ids select 'p2', post_community('붕어빵 파는 곳 생겼어요', null,
  'https://x.supabase.co/storage/v1/object/public/store-media/stories/00000000-0000-0000-0000-0000000700a2/a.jpg');
select ok((select title is null and image_url like '%/stories/00000000-0000-0000-0000-0000000700a2/a.jpg' from get_plaza_post('story', (select id from ids where k = 'p2'))),
          'T-TOWN-02 제목은 없어도 되고, 내 폴더의 사진은 붙음');
update community_posts set created_at = now() - interval '2 hours' where id = (select id from ids where k = 'p2');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a3","role":"authenticated"}';
insert into ids select 'p3', post_community('닉네임을 아직 안 정했어요');
select is((select author_name from get_plaza_post('story', (select id from ids where k = 'p3'))), '익명', 'T-TOWN-01 닉네임을 정하지 않았어도 익명');
update community_posts set created_at = now() - interval '5 hours' where id = (select id from ids where k = 'p3');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a4","role":"authenticated"}';
insert into ids select 'p4', post_community('자동으로 지어 준 닉네임이에요');
select is((select author_name from get_plaza_post('story', (select id from ids where k = 'p4'))), '익명', 'T-TOWN-01 내 정보에 자동으로 지어 준 "익명의 오소리 NNN"도 익명');
update community_posts set created_at = now() - interval '6 hours' where id = (select id from ids where k = 'p4');
-- 예전에 올린 글(그때는 닉네임이나 새로 지은 익명 이름을 적었다)도 익명으로 읽힌다
update community_posts set anon_name = '자연의 오소리1' where id = (select id from ids where k = 'p3');
select is((select author_name from get_plaza_posts(60) where id = (select id from ids where k = 'p3')), '익명', 'T-TOWN-01 예전에 닉네임으로 적힌 글도 익명으로 읽힘');

-- 사장님 글: 가게 이름으로 보인다
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700b1","role":"authenticated"}';
insert into ids select 's1', save_store_post('00000000-0000-0000-0000-0000000700e1', E'신메뉴 소식\n겨울 신메뉴를 준비하고 있어요', 'news');
update store_posts set created_at = now() - interval '1 hour' where id = (select id from ids where k = 's1');
select is((select kind || '|' || author_name || '|' || post_kind || '|' || source || '|' || coalesce(title, '-') || '|' || split_part(body, E'\n', 1) from get_plaza_post('store', (select id from ids where k = 's1'))),
          'store|시험호떡|news|owner|-|신메뉴 소식', 'T-TOWN-03 사장님 글은 가게 이름 · 종류와 함께 나옴 (제목 칸은 없고 내용의 첫 줄이 제목)');
select ok((select is_mine and store_id = '00000000-0000-0000-0000-0000000700e1' from get_plaza_post('store', (select id from ids where k = 's1'))), 'T-TOWN-03 내 가게의 글은 내 글');

-- 동네 이야기에 함께, 새 글부터
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a1","role":"authenticated"}';
select is((select array_agg(i.k order by f.ord) from (select t.id, row_number() over () as ord from get_plaza_posts(60) t) f join ids i on i.id = f.id),
          array['s1', 'p2', 'p1', 'p3', 'p4'], 'T-TOWN-04 주민 글과 사장님 글이 함께, 새 글부터 나옴');
select ok((select not is_mine from get_plaza_posts(60) where id = (select id from ids where k = 's1')), 'T-TOWN-04 남의 가게 글은 내 글이 아님');
select ok((select is_mine from get_plaza_posts(60) where id = (select id from ids where k = 'p1')), 'T-TOWN-04 내가 쓴 주민 글은 내 글');

-- ── 댓글: 글마다 익명 번호 ──
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a2","role":"authenticated"}';
select is(pg_temp.say('c1', 1, 'story', 'p1', '둑방길이 좋아요'), '익명1', 'T-TOWN-05 그 글에 처음 댓글을 단 사람이 1번');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a3","role":"authenticated"}';
select is(pg_temp.say('c2', 2, 'story', 'p1', '저도 궁금해요'), '익명2', 'T-TOWN-05 다음 사람은 2번');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a2","role":"authenticated"}';
select is(pg_temp.say('c3', 3, 'story', 'p1', '아침에 가 보세요'), '익명1', 'T-TOWN-05 같은 사람은 같은 글에서 같은 번호');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a1","role":"authenticated"}';
select is(pg_temp.say('c4', 4, 'story', 'p1', '고마워요'), '글쓴이', 'T-TOWN-05 글쓴이는 번호 없이 글쓴이');
select ok((select role = 'writer' and anon_no is null from community_comments where id = (select id from ids where k = 'c4')), 'T-TOWN-05 글쓴이는 번호를 쓰지 않음');

-- 다른 글에서는 다시 1번부터
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a3","role":"authenticated"}';
select is(pg_temp.say('d1', 5, 'story', 'p2', '어디예요?'), '익명1', 'T-TOWN-06 다른 글에서는 다시 1번부터 (앞 글에서는 2번이던 사람)');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a1","role":"authenticated"}';
select is(pg_temp.say('d2', 6, 'story', 'p2', '저도 가 볼래요'), '익명2', 'T-TOWN-06 글마다 따로 센다');

-- 사장님 글의 댓글: 그 가게 사장님은 가게 이름으로
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a1","role":"authenticated"}';
select is(pg_temp.say('e1', 7, 'store', 's1', '오늘 영업하시나요?'), '익명1', 'T-TOWN-07 사장님 글에도 댓글을 달고 1번부터');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700b1","role":"authenticated"}';
select is(pg_temp.say('e2', 8, 'store', 's1', '네! 정상 영업합니다', 'e1'), '시험호떡', 'T-TOWN-07 그 가게 사장님은 가게 이름으로 보임');
select ok((select role = 'owner' and anon_no is null and parent_id = (select id from ids where k = 'e1') from community_comments where id = (select id from ids where k = 'e2')),
          'T-TOWN-07 사장님 표시가 붙고, 답글로 달림');
select is(pg_temp.say('x1', 9, 'story', 'p1', '호떡 사장도 산책 좋아해요'), '익명3', 'T-TOWN-07 사장님도 남의 글에서는 익명 번호');

-- ── 답글은 한 단계만 ──
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a2","role":"authenticated"}';
select is(pg_temp.say('e3', 10, 'store', 's1', '감사합니다!', 'e2'), '익명2', 'T-TOWN-08 답글에 답글을 달 수 있음');
select is((select parent_id from community_comments where id = (select id from ids where k = 'e3')), (select id from ids where k = 'e1'),
          'T-TOWN-08 답글에 답하면 처음 댓글 아래로 감 (한 단계만)');
select throws_ok($$ select post_plaza_comment('story', (select id from ids where k = 'p2'), '엉뚱한 답글', (select id from ids where k = 'c1')) $$,
                 'P0001', 'NOT_FOUND', 'T-TOWN-08 다른 글의 댓글에는 답글을 못 닮');

-- ── 댓글 좋아요 ──
select toggle_comment_like((select id from ids where k = 'e2'), true);
select toggle_comment_like((select id from ids where k = 'e2'), true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700c1","role":"authenticated","is_anonymous":true}';
select toggle_comment_like((select id from ids where k = 'e2'), true);
select is((select (c ->> 'like_count')::int from get_plaza_post('store', (select id from ids where k = 's1')) p, jsonb_array_elements(p.comments) c where c ->> 'id' = (select id::text from ids where k = 'e2')),
          2, 'T-TOWN-09 댓글 좋아요는 한 사람이 한 번, 익명 세션도 누를 수 있음');
select ok((select (c ->> 'liked_by_me')::boolean from get_plaza_post('store', (select id from ids where k = 's1')) p, jsonb_array_elements(p.comments) c where c ->> 'id' = (select id::text from ids where k = 'e2')),
          'T-TOWN-09 내가 눌렀는지 알려 줌');
select toggle_comment_like((select id from ids where k = 'e2'), false);
select is((select count(*)::int from community_comment_likes where comment_id = (select id from ids where k = 'e2')), 1, 'T-TOWN-09 다시 누르면 빠짐');
select throws_ok($$ select post_plaza_comment('story', (select id from ids where k = 'p1'), '익명 세션') $$, 'P0001', 'LOGIN_REQUIRED', 'T-TOWN-10 익명 세션은 댓글을 못 씀');

-- ── 글 하나 보기 ──
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a1","role":"authenticated"}';
select is((select string_agg(c ->> 'name', ',' order by t.ord) from get_plaza_post('store', (select id from ids where k = 's1')) p, jsonb_array_elements(p.comments) with ordinality t(c, ord)),
          '익명1,시험호떡,익명2', 'T-TOWN-11 댓글은 올린 순서대로');
select is((select comment_count from get_plaza_post('store', (select id from ids where k = 's1'))), 3, 'T-TOWN-11 댓글 수');
select ok((select bool_and(not (c ? 'author_id')) from get_plaza_post('story', (select id from ids where k = 'p1')) p, jsonb_array_elements(p.comments) c),
          'T-TOWN-11 댓글 작성자 id 는 내보내지 않음');

-- 지운 댓글: 답글이 남아 있으면 자리만, 없으면 사라진다
select delete_community_comment((select id from ids where k = 'e1'));
select ok((select (c ->> 'deleted')::boolean and c ->> 'body' is null from get_plaza_post('store', (select id from ids where k = 's1')) p, jsonb_array_elements(p.comments) c where c ->> 'id' = (select id::text from ids where k = 'e1')),
          'T-TOWN-12 답글이 달린 댓글을 지우면 자리만 남고 내용은 없음');
select is((select comment_count from get_plaza_post('store', (select id from ids where k = 's1'))), 2, 'T-TOWN-12 지운 댓글은 수에서 빠짐');
select delete_community_comment((select id from ids where k = 'd2'));
select is((select jsonb_array_length(comments) from get_plaza_post('story', (select id from ids where k = 'p2'))), 1, 'T-TOWN-12 답글이 없는 댓글을 지우면 목록에서 사라짐');
select throws_ok($$ select toggle_comment_like((select id from ids where k = 'd2'), true) $$, 'P0001', 'NOT_FOUND', 'T-TOWN-12 지운 댓글에는 좋아요를 못 누름');
select throws_ok($$ select post_plaza_comment('store', (select id from ids where k = 's1'), '지운 댓글에 답글', (select id from ids where k = 'e1')) $$,
                 'P0001', 'NOT_FOUND', 'T-TOWN-12 지운 댓글에는 답글을 못 닮');

-- 지우고 다시 써도 같은 번호
update community_comments set created_at = created_at - interval '1 hour' where author_id = '00000000-0000-0000-0000-0000000700a1';
select is(pg_temp.say('d3', 12, 'story', 'p2', '다시 왔어요'), '익명2', 'T-TOWN-13 댓글을 지우고 다시 써도 그 글에서의 번호는 그대로');

-- ── 번호가 겹치지 않게 ──
reset request.jwt.claims;
select throws_ok($$ insert into community_comment_numbers (post_id, user_id, no) values ((select id from ids where k = 'p1'), '00000000-0000-0000-0000-0000000700c1', 1) $$,
                 '23505', null, 'T-TOWN-14 한 글에서 같은 번호를 두 사람이 가질 수 없음');
select throws_ok($$ insert into community_comment_numbers (post_id, user_id, no) values ((select id from ids where k = 'p1'), '00000000-0000-0000-0000-0000000700a2', 9) $$,
                 '23505', null, 'T-TOWN-14 한 글에서 한 사람이 번호를 둘 가질 수 없음');
select ok(not exists (select 1 from community_comments c where c.role = 'writer' and c.anon_name <> '글쓴이')
          and not exists (select 1 from community_comments c where c.role = 'resident' and c.anon_no is null),
          'T-TOWN-15 모든 댓글(예전 댓글 포함): 글쓴이는 글쓴이, 그 밖의 사람은 번호가 있음');
-- 예전 댓글은 자료에 "익명의 오소리 N"으로 남아 있어도, 읽을 때는 번호로 "익명N"
update community_comments set anon_name = '익명의 오소리 ' || anon_no where id = (select id from ids where k = 'c1');
select is((select c ->> 'name' from get_plaza_post('story', (select id from ids where k = 'p1')) p, jsonb_array_elements(p.comments) c where c ->> 'id' = (select id::text from ids where k = 'c1')),
          '익명1', 'T-TOWN-15 예전 댓글의 이름도 번호로 읽힘');
select ok(not exists (select 1 from (select c.post_id, c.store_post_id, max(c.anon_no) as m, count(distinct c.anon_no) as n
                                       from community_comments c where c.role = 'resident' group by 1, 2) t where t.m <> t.n),
          'T-TOWN-15 글마다 번호가 1번부터 빠짐없이 이어짐');

-- ── 글 고치기 · 예전 함수 · 권한 ──
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a1","role":"authenticated"}';
select update_community_post((select id from ids where k = 'p1'), '저녁에 걷기 좋은 길을 알려 주세요', '산책길 추천해 주세요', null);
select ok((select title = '산책길 추천해 주세요' and updated_at is not null from get_plaza_post('story', (select id from ids where k = 'p1'))), 'T-TOWN-16 제목을 고치면 고친 시각이 남음');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000700a2","role":"authenticated"}';
select throws_ok($$ select update_community_post((select id from ids where k = 'p1'), '남이 고침') $$, 'P0001', 'NOT_FOUND', 'T-TOWN-16 남의 글은 못 고침');
update community_comments set created_at = created_at - interval '1 hour' where author_id = '00000000-0000-0000-0000-0000000700a2';
insert into ids select 'old1', post_community_comment((select id from ids where k = 'p1'), '예전 화면에서 쓴 댓글');
select is((select anon_name from community_comments where id = (select id from ids where k = 'old1')), '익명1',
          'T-TOWN-17 예전 화면이 부르는 댓글 함수도 같은 번호 규칙을 따름');
reset request.jwt.claims;
select ok(not has_table_privilege('authenticated', 'community_comment_numbers', 'select') and not has_table_privilege('anon', 'community_comment_likes', 'select')
          and not has_function_privilege('anon', 'post_plaza_comment(text, uuid, text, uuid)', 'execute')
          and has_function_privilege('anon', 'get_plaza_posts(integer)', 'execute'),
          'T-TOWN-18 번호 · 좋아요 표는 직접 못 읽고, 댓글은 로그인해야 쓰며, 목록은 누구나 읽음');

-- ── 가게 화면의 공지 탭 ──
insert into store_posts (store_id, kind, body, source, created_by, created_at)
select '00000000-0000-0000-0000-0000000700e1', 'news', '소식 ' || g, 'owner'::notice_source, '00000000-0000-0000-0000-0000000700b1', now() - make_interval(mins => g)
  from generate_series(1, 25) g;
insert into store_posts (store_id, kind, body, source, created_by, created_at, deleted_at) values
  ('00000000-0000-0000-0000-0000000700e1', 'notice', '오래된 공지', 'owner', '00000000-0000-0000-0000-0000000700b1', now() - interval '30 days', null),
  ('00000000-0000-0000-0000-0000000700e1', 'notice', '지운 공지', 'owner', '00000000-0000-0000-0000-0000000700b1', now() - interval '2 days', now()),
  ('00000000-0000-0000-0000-0000000700e1', 'notice', '새 공지', 'owner', '00000000-0000-0000-0000-0000000700b1', now() - interval '1 day', null);
select is((select string_agg(f.body, ',' order by f.ord) from (select n.body, row_number() over () as ord from get_store_notices('00000000-0000-0000-0000-0000000700e1') n) f),
          '새 공지,오래된 공지', 'T-TOWN-19 가게 공지는 소식이 스무 개 넘게 쌓여도 모두, 새 글부터 (소식 · 지운 공지는 빠짐)');
select ok(has_function_privilege('anon', 'get_store_notices(uuid, integer)', 'execute'), 'T-TOWN-19 가게 공지는 누구나 읽음');

-- ── 사장님 글의 가게 사진 ──
select ok((select author_image is null from get_plaza_post('store', (select id from ids where k = 's1'))), 'T-TOWN-20 가게 사진이 없으면 비어 있음');
insert into store_photos (store_id, category, url, sort) values
  ('00000000-0000-0000-0000-0000000700e1', 'store', 'https://x.test/second.jpg', 2),
  ('00000000-0000-0000-0000-0000000700e1', 'store', 'https://x.test/first.jpg', 1);
select is((select author_image from get_plaza_post('store', (select id from ids where k = 's1'))), 'https://x.test/first.jpg', 'T-TOWN-20 가게 프로필 사진이 없으면 가게 사진 첫 장');
update stores set logo_url = 'https://x.test/logo.jpg' where id = '00000000-0000-0000-0000-0000000700e1';
select is((select author_image from get_plaza_posts(60) where id = (select id from ids where k = 's1')), 'https://x.test/logo.jpg', 'T-TOWN-20 가게 프로필 사진이 있으면 그것');
select ok((select author_image is null from get_plaza_post('story', (select id from ids where k = 'p1'))), 'T-TOWN-20 주민 글에는 사진 이름표가 없음');

select * from finish();
rollback;
