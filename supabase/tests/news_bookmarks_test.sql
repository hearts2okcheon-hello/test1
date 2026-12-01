-- 옥천신문 보관함 (test.md T-BOOK, ADR-034)
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000b00d1', 'book1@test.local'),
  ('00000000-0000-0000-0000-0000000b00d2', 'book2@test.local');
insert into auth.users (id, is_anonymous) values ('00000000-0000-0000-0000-0000000b00c1', true);

select ok(not has_table_privilege('anon', 'news_bookmarks', 'select') and not has_table_privilege('authenticated', 'news_bookmarks', 'select'), 'T-BOOK-01 보관함 표를 직접 못 읽음');
select ok(not has_function_privilege('anon', 'toggle_news_bookmark(text, boolean, text, text, text, text)', 'execute'), 'T-BOOK-01 공개 키로는 담지 못함');
select ok(not has_function_privilege('anon', 'get_my_news_bookmarks()', 'execute'), 'T-BOOK-01 공개 키로는 보관함을 못 읽음');

-- 익명 세션은 내 공간이 없다
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000b00c1","role":"authenticated","is_anonymous":true}';
select throws_ok($$ select toggle_news_bookmark('990001', true, '제목') $$, 'P0001', 'LOGIN_REQUIRED', 'T-BOOK-02 익명 세션은 담지 못함');

-- 카카오로 로그인한 사람
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000b00d1","role":"authenticated"}';
select toggle_news_bookmark('990001', true, '  옥천 겨울 축제 열린다  ', '줄거리', 'https://cdn.okinews.com/news/photo/a.jpg', '2026-11-28 09:10');
select toggle_news_bookmark('990001', true, '다른 제목', null, null, null);
select is((select count(*)::int from news_bookmarks where article_id = '990001'), 1, 'T-BOOK-03 같은 기사는 한 번만 담김');
select is((select title from news_bookmarks where article_id = '990001' and user_id = '00000000-0000-0000-0000-0000000b00d1'), '옥천 겨울 축제 열린다',
          'T-BOOK-03 제목의 앞뒤 빈칸을 떼고, 처음 담은 내용을 그대로 둠');

select toggle_news_bookmark('990002', true, '둘째 기사', null, 'https://evil.example/x.png', '어제');
select ok((select image is null and published_at is null from news_bookmarks where article_id = '990002' and user_id = '00000000-0000-0000-0000-0000000b00d1'),
          'T-BOOK-04 옥천신문 사진 주소가 아니거나 날짜 모양이 아니면 비워 둠');
select throws_ok($$ select toggle_news_bookmark('abc', true, '제목') $$, 'P0001', 'NOT_FOUND', 'T-BOOK-04 기사 번호가 아니면 거절');
select throws_ok($$ select toggle_news_bookmark('990003', true, '   ') $$, 'P0001', 'INVALID_BODY', 'T-BOOK-04 제목 없이는 담지 못함');

select is((select array_agg(b.article_id order by b.saved_at desc, b.article_id desc) from get_my_news_bookmarks() b), array['990002', '990001'],
          'T-BOOK-05 내 보관함에 담은 기사가 나옴');
select is((select published_at from get_my_news_bookmarks() where article_id = '990001'), '2026-11-28 09:10', 'T-BOOK-05 기사가 올라온 날을 함께 돌려줌');

-- 다른 사람
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000b00d2","role":"authenticated"}';
select is((select count(*)::int from get_my_news_bookmarks()), 0, 'T-BOOK-06 남의 보관함은 보이지 않음');
select toggle_news_bookmark('990001', true, '옥천 겨울 축제 열린다');
select is((select bookmarks from get_news_stats(array['990001'])), 2, 'T-BOOK-07 기사마다 담은 사람 수');
select ok((select bookmarked_by_me from get_news_stats(array['990001'])), 'T-BOOK-07 내가 담았는지');
select ok((select not bookmarked_by_me and bookmarks = 1 from get_news_stats(array['990002'])), 'T-BOOK-07 내가 담지 않은 기사');
select is((select bookmarks from get_my_news_bookmarks() where article_id = '990001'), 2, 'T-BOOK-07 보관함 목록에도 담은 사람 수');
select toggle_news_bookmark('990001', false);
select is((select bookmarks from get_news_stats(array['990001'])), 1, 'T-BOOK-08 빼면 수가 줄어듦');
select ok((select likes = 0 and views = 0 and not liked_by_me from get_news_stats(array['990001'])), 'T-BOOK-08 예전 칸(조회 · 공감)도 그대로 돌려줌');

-- 한 사람이 200개까지
reset request.jwt.claims;
insert into news_bookmarks (user_id, article_id, title)
select '00000000-0000-0000-0000-0000000b00d1', (800000 + g)::text, '채움' from generate_series(1, 198) g;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000b00d1","role":"authenticated"}';
select throws_ok($$ select toggle_news_bookmark('990009', true, '넘침') $$, 'P0001', 'TOO_MANY_BOOKMARKS', 'T-BOOK-09 200개까지 담을 수 있음');

-- 계정을 지우면 보관함도 지워진다
select delete_my_account();
reset request.jwt.claims;
select is((select count(*)::int from news_bookmarks where user_id = '00000000-0000-0000-0000-0000000b00d1'), 0, 'T-BOOK-10 계정을 지우면 보관함도 지워짐');

select * from finish();
rollback;
