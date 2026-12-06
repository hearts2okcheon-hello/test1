# design.md — Application Design

> cps.md의 솔루션을 시스템으로 옮긴 문서. 스택 · 데이터 모델 · 상태 규칙 · UI/UX · API.
> 상태 표시 규칙(§3)이 이 앱의 심장이다. 화면·API·테스트는 전부 이 규칙을 따른다.

---

## 1. 기술 스택

| 영역 | 선택 | 이유 |
|---|---|---|
| 프레임워크 | Next.js 15 (App Router) + TypeScript | 팀 기존 스택, Vercel 배포 일체화 |
| 스타일 | Tailwind CSS | 큰 버튼·고대비 UI를 빠르게 |
| DB·인증 | Supabase (Postgres + Auth + RLS) | 무료 티어, RLS로 권한 규칙을 DB에 둠 |
| 배포 | Vercel | 프리뷰 배포로 시범 운영 전 점검 |
| 시간대 | `Asia/Seoul` 고정 | "오늘"의 경계가 기능의 핵심 |

상세 버전·명령어는 stack.md. 결정 이유는 adr.md.

---

## 2. 사용자와 권한

| 역할 | 인증 | 할 수 있는 것 |
|---|---|---|
| 주민(열람) | 없음 | 마을방송·가게 팻말 보기 |
| 이웃(제보) | Supabase 익명 로그인 (화면엔 안 보임) | 제보 4종, 나도 봤어요 |
| 사장님 | **사장님 코드** (전화번호당 1개, 옥천신문 발급) → 그 기기의 익명 세션이 연결됨 | 가게 등록·수정, 소식·공지, 임시휴무, 공지 5종·쪽지, 확인 질문 네/아니요, 자기 가게 댓글 삭제 |
| 옥천신문(관리자) | 이메일 로그인, `role = admin` | 확인 표시, 대리 등록, 사장님 코드 발급, 가게 등록, 게시물 관리 |

- 이웃 제보의 신원은 어디에도 노출하지 않는다. 익명 세션 id는 중복 제보·도배 방지에만 쓴다.
- 사장님 연결 방식은 adr.md ADR-006. 옥천신문이 전화·방문으로 사장님임을 확인한 뒤 코드를 불러 드리고, 사장님은 "내 가게" 탭에 한 번 넣는다. 가족 휴대폰도 같은 코드로 연결할 수 있고, 10분 안에 5번 틀리면 잠시 막힌다. 카카오 로그인은 나중에 다시 검토한다.

---

## 3. 상태 표시 규칙 (핵심)

### 3.1 공지 종류 (사장님·옥천신문 대리)
| 코드 | 버튼 문구 | 팻말 | 유효기간 |
|---|---|---|---|
| `open` | 영업 중이에요 | 영업 중 | 오늘 닫는 시각(등록한 영업시간, 캘린더의 일찍 닫기 반영 — `_okc_today_close`). 닫는 시각을 모르거나(영업시간 없음 · 자정을 넘겨 영업) 이미 지난 뒤에 누르면 당일 자정 (ADR-033) |
| `closed_today` | 오늘 쉬어요 | 오늘 휴무 | 당일 자정 |
| `early_open` | 오늘 일찍 열어요 | 일찍 열어요 (○시 오픈) | 평소 여는 시각(등록한 영업시간 — `_okc_today_open`). 그 뒤로는 등록한 영업시간대로 보인다. 여는 시각을 모르거나 이미 지났으면 영업 중이에요와 같다 (ADR-038) |
| `late_open` | 오늘 늦게 열어요 | 늦게 열어요 (○시 오픈) | 시각을 골랐으면 그 시각에 만료(→ 소식 없음), 안 골랐으면 당일 자정 |
| `break` | 잠깐 쉬어요 | 잠깐 쉬어요 (○시까지 쉬어요) | 시각을 골랐으면 그 시각에 만료, 안 골랐으면 당일 자정 (ADR-038) |
| `sold_out` | 재료 소진 | 재료 소진 | 당일 자정 |
| `early_close` | 오늘 일찍 닫아요 | 일찍 닫아요 (○시 마감) | 당일 자정 |
| `out` | 외출 중 | 외출 중 (○시까지 외출) | 시각을 골랐으면 그 시각에 만료, 안 골랐으면 당일 자정 (ADR-014) |

"당일 자정"은 다음 날 00:00(Asia/Seoul)을 뜻한다. `expires_at`은 이 값으로 저장하고, 23:59:59에는 유효, 00:00:00에는 만료로 판단한다.

`early_open` · `late_open` · `break` · `out` · `early_close`는 누르는 즉시 방송되고, 그 뒤에 시각을 묻는 칸이 뜬다("몇 시에 여세요? · 몇 시까지 쉬세요? · 몇 시에 돌아오세요? · 몇 시에 닫으세요?", 선택. 고르면 같은 공지를 시각과 함께 다시 방송). 쪽지는 최대 40자, 빠른 문구 3개 + 직접 쓰기, 선택.

**오늘 소식 버튼과 취소 (ADR-038):** 내 가게 화면의 "오늘 소식" 버튼은 여섯 개(오늘 일찍 열어요 · 오늘 늦게 열어요 · 잠깐 쉬어요 · 재료 소진 · 외출 중 · 오늘 일찍 닫아요)이고, 영업 중 · 오늘 휴무는 그 위 "오늘의 가게 상태" 두 칸으로 고른다(옥천신문 대리 등록 화면은 여덟 개). **켜진 버튼을 다시 누르면 취소된다**(`cancel_notice`): 그 알림과 같은 버튼을 이어 누른 알림(시각 없이 누른 뒤 시각을 고른 것)을 함께 지우고, 밀려났던 앞 알림 가운데 아직 끝날 때가 안 된 것을 되살린다. 그래서 가게 상태가 앞의 것으로 돌아가고, 홈의 실시간 가게소식에서도 그 알림이 사라진다. 이웃 제보에 답해서 생긴 알림은 지우지 않고 끝내기만 한다.

### 3.2 제보 종류 (이웃)
| 코드 | 버튼 문구 | 확인 질문 (사장님에게) | 유효기간 |
|---|---|---|---|
| `seen_closed` | 문 닫혀 있었어요 | 오늘 문 닫았나요? | 3시간 `(가정)` |
| `seen_open` | 열려 있었어요 | 지금 열려 있나요? | 3시간 `(가정)` |
| `seen_sold_out` | 재료 다 떨어졌대요 | 재료 다 떨어졌나요? | 3시간 `(가정)` |
| `seen_long_line` | 줄이 길어요 | (질문 없음 — 확인 불필요) | 1시간 `(가정)` |

- 사장님이 **"네"** → 대응 공지가 출처 `owner`로 생성되고 제보는 `confirmed`.
  (`seen_closed`→`closed_today`, `seen_open`→`open`, `seen_sold_out`→`sold_out`)
- 사장님이 **"아니요"** → 제보는 `rejected`, 반대 공지가 출처 `owner`로 생성된다(프로토타입 문구를 따름).
  (`seen_closed`→"아니요, 열었어요"→`open`, `seen_open`→"아니요, 쉬어요"→`closed_today`, `seen_sold_out`→"아니요, 있어요"→`open`)
- 옥천신문이 확인 → 위와 같고 출처는 `okcheon`.
- `seen_long_line`은 상태가 아니라서 팻말을 바꾸지 않는다(상세의 제보 목록에만 1시간 보임).
- 아무도 답하지 않으면 유효기간 후 `expired`.

### 3.3 가게의 '지금' 팻말 결정 순서
가게마다 아래 순서로 **첫 번째로 해당하는 것** 하나를 팻말로 쓴다.

1. 유효한 공지 중 가장 최근 것 (출처 `owner` 또는 `okcheon`) → 해당 팻말 + 출처 배지 + 알린 시각
2. 유효한 `pending` 제보가 있으면 → **"확인 중"** + 제보 내용 + "이웃 제보" 배지 + 제보 시각 + 나도 봤어요 수
3. 둘 다 없으면 → **"소식 없음"** + 평소 영업시간 (있으면)

- **절대 규칙:** 3번에서 평소 영업시간 안이라도 팻말을 "영업 중"으로 표시하지 않는다. 영업시간으로 계산한 영업 상태는 팻말과 별개로 `okc_schedule_status`가 내고 "등록한 영업시간 기준" 문구와 함께 보여 준다 (ADR-007).
- **임시휴무:** 오늘이 기간 안이면 팻말은 `temp_closed`. 임시휴무보다 나중에 올린 유효 공지가 있으면 그 공지가 우선한다.
- 공지가 있어도 그 이후 들어온 `pending` 제보는 상세 화면에 "이웃 제보 (확인 중)"로 따로 보인다(팻말은 공지가 우선). 공지와 제보가 엇갈리면 관리자 화면의 "엇갈림" 목록에 뜬다.
- 만료가 임박한 정보(남은 시간 < 1시간)는 흐리게 표시 `(가정)`.

### 3.4 출처 배지
| 배지 | 조건 |
|---|---|
| 사장님 | 공지 `source = owner` (직접 공지 또는 제보에 "네") |
| 옥천신문 확인 | 공지 `source = okcheon` (대리 등록 또는 확인) |
| 이웃 제보 | `pending` 제보 |

배지 옆에는 항상 상대 시각("12분 전 알림", "오전 9:40 확인")을 쓴다.

---

## 4. 데이터 모델 (Supabase / Postgres)

```sql
-- 역할
create type user_role as enum ('owner', 'admin');
create type notice_kind as enum ('open', 'closed_today', 'late_open', 'sold_out', 'early_close', 'out', 'early_open', 'break'); -- out = 외출 중 (ADR-014) · early_open = 일찍 열어요 · break = 잠깐 쉬어요 (ADR-038)
create type notice_source as enum ('owner', 'okcheon');
create type report_kind as enum ('seen_closed', 'seen_open', 'seen_sold_out', 'seen_long_line');
create type report_status as enum ('pending', 'confirmed', 'rejected', 'expired');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role user_role not null,
  display_name text,
  phone text,                       -- 옥천신문이 연락용으로만 사용
  created_at timestamptz default now()
);

create table stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,                    -- 식당·카페·약국·의원 등
  address text,
  regular_hours jsonb,              -- { "mon": [["11:00","21:00"]], "sun": null, ... }
  is_pilot boolean default true,    -- 시범 참여 가게
  created_at timestamptz default now()
);

-- store_codes 는 ADR-007에서 owner_codes 로 대체됨. 추가 표는 §4 끝 참고
create table store_codes (           -- (삭제됨) 가게 코드 (ADR-006)
  store_id uuid primary key references stores(id),
  code text unique not null,        -- 숫자 6자리
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

create table store_members (         -- 코드를 넣은 기기 = 사장님. 한 가게에 여러 기기 가능
  store_id uuid references stores(id),
  user_id uuid references profiles(id),
  created_at timestamptz default now(),
  primary key (store_id, user_id)
);

create table code_attempts (         -- 틀린 코드 연속 입력 제한용
  id bigserial primary key,
  user_id uuid not null,
  ok boolean not null,
  created_at timestamptz default now()
);

create table notices (
  id uuid primary key default gen_random_uuid(),
  store_id uuid references stores(id) not null,
  kind notice_kind not null,
  at_time time,                     -- late_open · early_open 의 오픈 시각 / early_close 의 마감 시각 / out · break 가 끝나는 시각
  memo text check (char_length(memo) <= 40),
  source notice_source not null,
  created_by uuid references profiles(id) not null,
  from_report_id uuid,              -- 제보 확인으로 생긴 공지면 연결
  created_at timestamptz default now(),
  expires_at timestamptz not null,
  ended_at timestamptz              -- 사장님이 수동 종료 / 새 공지로 대체
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  store_id uuid references stores(id) not null,
  kind report_kind not null,
  reporter_id uuid not null,        -- 익명 auth uid. 화면 노출 금지
  status report_status default 'pending',
  resolved_by uuid references profiles(id),
  resolved_source notice_source,
  resolved_at timestamptz,
  created_at timestamptz default now(),
  expires_at timestamptz not null
);

create table report_agrees (          -- 나도 봤어요
  report_id uuid references reports(id) on delete cascade,
  user_id uuid not null,            -- 익명 auth uid
  created_at timestamptz default now(),
  primary key (report_id, user_id)
);

create table events (                -- 시범 지표 측정용
  id bigserial primary key,
  name text not null,               -- page_view, notice_created, report_created, confirm_answered ...
  store_id uuid,
  anon_id uuid,
  props jsonb,
  created_at timestamptz default now()
);
```

### 4.0 가게 페이지 표 (ADR-007, `20261107000000_store_profile.sql`)

`stores`에 `neighborhood`·`phone`(공개)·`intro` 추가. `owner_codes`(phone·code·store_id 각각 unique), `owner_code_members`, `store_menus`, `store_photos`(store/food/daily), `store_posts`(news/notice, 소프트 삭제), `post_likes`, `store_comments`(소프트 삭제), `temp_closures`(취소는 `canceled_at`). 버킷 `store-media`.

### 4.0-1 내 정보·가게 번호·캘린더 (ADR-014, `20261113010000_my_info_calendar.sql`)

- `profiles`: `display_name`(이름)·`area`(사는 곳)·`phone`·`avatar_url`·`registered_at`·`store_notice_ack_at`. 쓰기는 `save_my_profile`, `ack_store_notice`. 본인과 관리자만 읽는다.
- `profiles.wants_store`(가입할 때 "가게를 등록할 것입니까?" 답. true 예 · false 아니요 · null 아직 묻지 않음 = 예로 본다. ADR-019, `20261124000000_store_intent.sql`). `save_my_profile`의 `p_wants_store`로 쓰고(안 보내면 그대로), `get_owner_home().profile.wants_store`로 읽는다. 사장님 메뉴를 보일 사람은 `okc_owner_mode()` 한 곳에서 정한다(카카오 로그인 + 가게가 있거나 · 가게 코드를 받았거나 · 예라고 답함).
- `store_articles(store_id, article_id, title, image_url, published_at, created_by)`: 가게에 붙인 옥천신문 기사 (ADR-020, `20261124010000_store_articles.sql`). 가게·기사마다 하나, 가게마다 5개까지 `(가정)`. 쓰기는 관리자의 `admin_link_store_article`·`admin_unlink_store_article`, 읽기는 `get_store_articles`(누구나, 붙인 사람은 내보내지 않는다).
- `stores.store_phone`(가게 번호, 선택)·`store_phone_public`. 표 직접 읽기 권한이 없고 `get_store_detail`의 `profile.store_phone`(공개한 것)·`manage_store_phone`(관리자·사장님)으로만 준다.
- `store_day_plans(store_id, day, kind, start_time, end_time, note)`: kind 는 `late_open`·`early_close`·`out`, 가게·날짜·종류마다 하나. 쓰기는 `set_day_plan`(오늘~한 달, `closed`는 하루짜리 `temp_closures`로 넣는다)·`clear_day_plan`. 읽기는 `get_store_detail`의 `plans`.
- 가게 캘린더(ADR-015, `20261119000000_schedule_range.sql`): 화면은 `save_schedule`로 기간(시작일~끝나는 날)에 휴무·늦게 열기·일찍 닫기·외출을 넣고 고친다. 휴무는 `temp_closures` 한 줄, 나머지는 날짜마다 `store_day_plans` 한 줄이고 휴무일은 건너뛴다. 묶인 일정은 `clear_day_plans`로 한 번에 지운다. 화면에서는 이어진 날(같은 종류·시각·쪽지)을 하나의 일정으로 묶어 보여 준다(`lib/schedule.ts`).
- `okc_schedule_status`는 오늘 알린 공지와 오늘의 일정(늦게 열기·일찍 닫기·외출)을 반영한다. 값은 `open` 영업중 · `before_open` 영업 전(오늘 여는 시각 전, 늦게 열어요, 일찍 열어요로 알린 시각 전) · `break_time` 쉬는 시간(영업시간과 영업시간 사이, 캘린더의 외출 시간, 외출 중 · 잠깐 쉬어요) · `closed` 영업종료(오늘 영업을 마친 뒤, 재료 소진, 시각이 지난 일찍 닫아요) · `regular_holiday` 정기휴일 · `temp_closed` 임시휴무 · `unknown` 영업시간 정보 없음 (ADR-038, `20261202020000_schedule_status_words.sql`). 화면은 이 값을 `lib/signs.ts`의 `scheduleStyle`로 글자와 색으로 바꾸기만 하고, 모르는 값이 오면 "영업시간 정보 없음"으로 보인다.
- `profiles.nickname`(선택, 비우면 "익명의 오소리 NNN"). 관리자용 `admin_list_residents`·`admin_update_resident`, 본인용 `delete_my_account` (`20261113040000_nickname_residents_account.sql`).
- `community_posts.updated_at`(동네 이야기를 고친 시각. 한 번도 안 고친 글은 비어 있다. ADR-025, `20261124030000_community_edited_mark.sql`). `update_community_post`가 내용이 실제로 바뀐 때에만 적고, `get_community_posts`·`get_community_post`가 `updated_at`으로 돌려준다. 화면은 값이 있을 때만 "수정됨"을 붙인다. 고치기 전 내용은 보관하지 않는다.
- 동네 이야기 고쳐 짓기 (ADR-035, `20261201020000_plaza.sql`): `community_posts.title`(선택, 60자) · `image_url`(내 폴더 `stories/<내 id>/`의 사진만). 주민 글의 글쓴이는 "익명"이 기본이고, 글쓴이가 닉네임으로 쓰기를 고른 글에만 닉네임이 보인다(`community_posts.is_anonymous`, 기본값 참 — ADR-039, `20261202010000_quick_notices_plaza_split.sql`. 그 전에 올린 글은 모두 익명 그대로 — ADR-037, `20261201030000_plaza_names.sql`). `community_comments`에 `store_post_id`(사장님 글에 단 댓글. `post_id`와 둘 중 하나만) · `parent_id`(답글, 한 단계) · `anon_no` · `role`(writer 글쓴이 · owner 그 가게 사장님 · resident 그 밖의 사람). `community_comment_numbers`(글마다 누가 몇 번인지. 어떤 응답에도 나가지 않는다) · `community_comment_likes`(댓글 좋아요). 댓글 이름은 글마다 "익명1, 익명2 …"(처음 댓글을 단 순서, 같은 글에서는 같은 번호. 읽을 때 번호로 만든다), 글쓴이는 화면에서 "익명(글쓴이)", 그 가게 사장님은 가게 이름. 사장님 글에는 가게 사진(`author_image`: 가게 프로필 사진, 없으면 가게 사진 첫 장)을 함께 준다. 사장님 글(`store_posts`)에는 제목 칸이 없고 내용의 첫 줄이 제목이다.
- `news_bookmarks(user_id, article_id, title, summary, image, published_at, created_at)`: 옥천신문 보관함 (ADR-034, `20261201010000_news_bookmarks.sql`). 사람 · 기사마다 하나, 한 사람 200개까지 `(가정)`. 기사를 저장해 두지 않으므로 담을 때의 제목 · 줄거리 · 사진 주소(옥천신문 것만) · 올라온 날을 함께 적는다. 쓰기는 `toggle_news_bookmark`(카카오 로그인만), 읽기는 `get_my_news_bookmarks`(내 것만) · `get_news_stats`(기사마다 담은 사람 수와 내가 담았는지). 계정을 지우면 함께 지워진다.
- `stores.logo_url`(가게 프로필 사진, 쓰기는 `set_store_logo`). `get_store_signs`가 `logo_url`과 `card_photos`(갤러리 사진 먼저, 그다음 메뉴 사진, 4장까지)를 함께 준다 (`20261113030000_store_logo_card_photos.sql`).
- `stores.lat` · `stores.lng`(가게의 위도 · 경도, 선택. ADR-041, `20261203000000_store_points.sql`): 가까운 순과 거리 표시, 가게 화면의 지도에 쓴다. 둘 다 있거나 둘 다 없고, 우리나라 범위(위도 33~39 · 경도 124~132)만 적힌다(`stores_point_ok`). 주소를 저장하는 화면이 카카오 주소 검색으로 번지까지 맞은 주소의 좌표를 찾아 `register_store` · `update_store_profile` · `admin_register_store` · `admin_upsert_store`의 `p_lat` · `p_lng`로 보낸다(안 보내도 된다). 주소가 그대로면 좌표가 남고, 주소가 바뀌었는데 좌표가 없으면 옛 좌표를 지우고, 틀린 좌표는 버린다. `get_store_signs`가 줄 끝에 `lat` · `lng`를 주고 `get_store_detail` · `get_owner_home`의 `store`에도 함께 간다. **손님의 위치는 DB 에 오지 않는다** — 거리는 손님 기기에서만 계산한다(`lib/near.ts`, `components/useNearby.ts`).

### 4.1 파생 뷰
- `current_sign(store_id)` — §3.3 규칙으로 가게의 현재 팻말 1행을 계산하는 DB 함수. 규칙은 이 함수에만 구현한다. `get_store_signs()`, `get_store_detail()`, `get_owner_home()`, `get_today_feed()`는 이 함수를 호출해서 쓰고, 화면은 이 RPC들의 결과만 읽는다. **규칙을 화면 코드나 다른 RPC에 중복 구현하지 않는다.**
- `admin_get_queue()` RPC — 유효한 공지와 다른 `pending` 제보가 공존하는 가게(엇갈림), 또는 공지 없이 30분 넘게 사장님 답이 없는 제보(무응답).
- 실제 스키마는 `supabase/migrations/20261103000000_schema.sql`. 위 SQL에 더해 `notices.replaced_by`(되돌리기 · 취소 때 앞 알림을 되살리는 데 쓴다)가 있다.

### 4.2 무결성 규칙
- 같은 가게에 유효한 공지가 동시에 여러 개면 가장 최근 것만 유효 — 새 공지 생성 시 기존 유효 공지의 `ended_at`을 채운다(트랜잭션/RPC).
- 같은 익명 사용자는 같은 가게에 30분 안에 제보 1건만 `(가정)`.
- 자기 제보에 나도 봤어요 불가.
- 만료는 조회 시 `expires_at > now()`로 판단(크론 없이). `expired` 상태 갱신은 하루 1회 정리로 충분.

### 4.3 RLS 요약
**쓰기는 전부 §6의 RPC(security definer)로만 한다.** 테이블 정책은 읽기 위주로 최소화했다.

| 테이블 | 직접 select | 직접 쓰기 |
|---|---|---|
| stores | 모두 | 없음 (`admin_upsert_store` RPC) |
| notices | 모두 | 없음 (RPC) |
| reports | **없음** — `reporter_id` 비노출, RPC로만 읽음 | 없음 (RPC) |
| report_agrees | 없음 (RPC 집계) | 없음 (RPC) |
| owner_codes · owner_code_members · store_members · code_attempts · store_menus · store_photos · store_posts · post_likes · store_comments · temp_closures · store_articles · news_bookmarks · community_comment_numbers · community_comment_likes | 없음 (RPC) | 없음 (RPC) |
| profiles | 본인, admin | 없음 (RPC) |
| events | 없음 | 없음 (`log_event`는 page_view·store_view만) |

---

## 5. UI/UX

색·글꼴·형태·오소리 표정 쓰임은 **design-system.md**. 시안 원본은 `옥!소리 프로토타입.html`(클릭형 프로토타입).

### 5.1 원칙
- 모바일 세로 화면 기준(360px~). 데스크톱은 가운데 정렬 모바일 폭.
- **사장님 화면:** 버튼 최소 높이 64px, 본문 18px 이상, 한 화면 한 가지 일. 확인 단계 없이 누르면 방송되고 **"되돌리기"** 5초 토스트.
- **주민 화면:** 팻말 색 + 글자로 상태 표현(색만으로 구분 금지).
- 팻말 색: 프로토타입 값 확정 (design-system.md §2). 상태마다 오소리 표정이 함께 바뀐다.
- 하단 탭은 MVP에서 **마을방송 · 내 가게** 두 개. 프로토타입의 동네지도·옥천소식·광장 소식은 확장 단계(brd §7).
- 사장님 화면: 오늘 알린 것이 없으면 등록한 영업시간으로 계산한 영업 상태(영업중 · 영업 전 · 쉬는 시간 · 영업종료 …)를 그대로 보여 주고 "등록한 영업시간대로 자동으로 바뀌어요. 평소와 다를 때만 눌러 주세요."라고 적는다. "오늘 문 여셨나요?"라고 묻는 카드와 알림은 2026-12-01에 없앴다 (ADR-033).
- 프로토타입의 알림(종) 아이콘은 MVP에서 뺀다. 푸시 알림이 없으므로(brd §7) 누르면 아무 일도 없는 아이콘을 두지 않는다.

### 5.2 화면 목록
| 경로 | 화면 | 사용자 |
|---|---|---|
| `/` | 홈 — 검색 아래 업종 탭(전체 · 식당 · 카페·디저트 · 미용 · 생활용품 · 패션 · 의료·건강 · 생활시설 · 식료품, 스크롤하면 위에 붙음). 탭마다 맨 위에 실시간 가게소식(글이 있을 때만. 제목 옆에 올라온 수 "N개", 글은 작은 칸(264×125)으로 옆으로 늘어놓아 밀어서 넘겨 본다: 영업중 · 임시휴무 · 외출 중 …처럼 그날 확인이 필요한 상태 알림만 열 개까지, 더 있으면 줄 끝의 "소식 더 보기"(전체 가게 목록으로). 사장님이 쓴 글은 여기 나오지 않고 소통광장의 사장님 소식에서 본다 — ADR-038. 글이 하나뿐이면 가로를 다 쓰는 한 칸. ADR-026). 전체 탭: 즐겨찾는 가게가 있으면 그 팻말 → 전체 가게. 묶음 탭: 아래로 카테고리마다 나뉜 가게(식당은 한식 → 중식 → …). 상태는 펼쳐서 고르고, 구역마다 10곳 이상이면 더 보기. 옥천신문 기사를 붙인 가게는 가게 칸에서 기사를 펼쳐 본다. 옆으로 밀면 탭이 넘어간다(실시간 가게소식 줄 위에서 밀면 그 줄만 넘어간다). 상태 고르기 왼쪽에 순서 고르기("기본 순 | 가까운 순"): 가까운 순을 누르면 브라우저가 위치를 물어보고, 허용하면 가까운 가게부터 놓고 가게 칸마다 거리("350m" · "1.4km")를 적는다. 전체 탭은 가까운 열 곳, 묶음 탭은 카테고리마다 그 안에서, 검색 결과도 가까운 순. 좌표가 없는 가게는 맨 뒤. 좁은 화면에서는 순서 · 상태 고르기가 제목 아래 줄로 내려간다. 내 위치는 기기에서만 쓰고 보내거나 저장하지 않는다. 처음 연 기기에는 시작 화면 뒤에 한 번만 기본 안내가 뜬다: 앱 설치(홈 화면 앱이면 뺌) → 검색 → 소통광장 → 내 공간(로그인 전이면 카카오 버튼까지). 사용자 테스트 사이트에서만 머리(로고 줄) 바로 아래에 테스트 안내 한 줄이 보인다 (ADR-016, ADR-017, ADR-020, ADR-022, ADR-026, ADR-041, ADR-045, ADR-046) | 주민 |
| `/stores` | 가게 목록 — 홈의 "더 보기"에서 들어온다. 분류 줄은 홈의 탭과 같다(전체 · 식당 · 카페·디저트 · 미용 … `?cat=<묶음>`. 홈의 "한식 더 보기"처럼 한 분류만 볼 때는 `&sub=<분류>` 가 붙고, 줄에서는 그 묶음이 켜진 채 제목이 분류 이름이다 — ADR-049), 목록 안 검색과 순서 고르기(기본 순 · 가까운 순 — 홈과 같은 것이고, 고른 순서는 두 화면이 함께 쓴다) · 상태 고르기. 가게 칸(홈 · 즐겨찾는 가게 화면과 같은 것)은 이름 · 팻말 아래에 글 두 줄: 첫 줄은 오늘 영업시간(오늘 알린 팻말이 있으면 출처 · 시각 · 쪽지), 둘째 줄은 "등록한 영업시간 기준" — 영업시간으로 계산한 상태(영업중 · 영업 전 · 쉬는 시간 · 영업종료 · 정기휴일)에 늘 붙고, 좁은 화면에서도 줄이지 않는다 (ADR-041, ADR-042) | 주민 |
| `/news` | 소통광장 — 맨 위에 옆으로 넘기는 광고 배너(가로 2 : 세로 1 로 크게, 바깥 테두리 없이 한 가지 바탕색. 내용은 `lib/banners.ts` — ADR-040. 사용자 테스트 사이트에서만 테스트용 세 장으로 바뀌고, 배너 위(머리 바로 아래)에 테스트 안내 한 줄이 보인다 — ADR-046), 그 아래 "우리동네 소식". 줄 고르기는 하나의 흰 바탕 안에 같은 너비의 세 칸이고(칸 높이 48, 고른 칸만 연한 초록 바탕 + 진한 초록 글자, 테두리 없음) 그 아래에 고른 줄의 안내문구 한 줄(12px). 줄은 셋: 옥천신문(최근 5일 기사, 왼쪽 사진 · 오른쪽 글의 카드: 올라온 날 · 제목 두 줄 · 줄거리 한 줄 · 보관함 단추와 담은 사람 수, 생활 기사 먼저. 공감 · 댓글은 없다 — ADR-034) · 동네이야기(주민 글) · 사장님 소식(사장님이 쓴 가게 소식 · 공지). 고른 줄은 `?tab=`에 남는다(없어진 이웃 제보 줄의 예전 주소는 동네 이야기로 연다). 줄마다 그 종류의 글만 새 글부터 나온다(작성자 고르기는 없다 — ADR-039). 동네이야기와 사장님 소식의 글은 흰 바탕의 한 칸 안에 놓이고 글 사이에만 얇은 선이 있다(글마다 카드로 나누지 않는다): 제목 한 줄(굵게) → 내용 두 줄까지 → 맨 아래 줄 왼쪽에 "글쓴이 | 올린 때", 오른쪽에 공감(엄지) · 댓글 수. 제목이 없는 글은 내용부터 보이고, 글마다 높이를 맞추지 않는다. 사진이 붙은 글만 오른쪽에 작은 사진. 글쓴이는 동네이야기면 "익명"(닉네임으로 쓴 글은 그 닉네임), 사장님 소식이면 가게 이름을 작게 적는다. 가게 사진 · "가게 보기" · "사장님" 표시는 목록에 없고, 공지 글에만 제목 앞에 공지 표시 (ADR-040). 글을 누르면 그 글 화면으로 가고, 내가 쓴 글(내 가게의 글)에는 아래 줄 끝에 점 세 개 메뉴(수정 · 삭제). 팻말 알림 · 임시휴무 · 이웃 제보는 여기에 놓지 않는다(홈과 가게 화면에서 본다). 쓰기 버튼은 아래 탭 줄 위 16px 에 늘 떠 있고, 가게 소식·공지 쓰기는 `okc_owner_mode()`가 참일 때만 (ADR-018, ADR-019, ADR-023, ADR-025, ADR-035, ADR-037, ADR-039, ADR-040) | 주민 |
| `/stores/[id]` | 가게 상세 — 맨 위에 사진(옆으로 밀어 넘김, 누르면 크게. 가게를 고칠 수 있으면 "사진 고치기"), 그 아래 탭 세 개(주소는 바뀌지 않는다). **홈:** 오늘 소식 머리말(오늘 알린 팻말을 큰 한 줄로 + 상태 칩 · 시각 · 출처 · 쪽지. 확인 전 제보는 "…다는 제보가 있어요" + "사장님 확인 전 · 방문 전 참고해 주세요 · 시각", 같은 내용의 확인 전 제보가 둘 이상이면 가운데가 "제보 6건" — ADR-048. 오늘 알린 것이 없으면 영업시간으로 계산한 상태 칩 + "등록한 영업시간 기준") → 오늘 영업 예정(캘린더 일정과 오늘 알린 팻말 — 오늘 쉬어요 · 시각을 고른 일찍 닫아요 · 늦게 열어요 · 일찍 열어요 — 을 적용한 오늘의 시간을 크게 + 달라진 점 칩 + 출처("사장님 등록" · "사장님 알림" · "옥천신문 확인") + 평소 시간. 확인 전 제보는 시간을 바꾸지 않는다. "요일별 영업시간 보기"를 펼치면 월요일부터 일요일까지의 평소 영업시간 표(오늘 요일은 굵게) + 내일부터 1주일 안에 달라지는 날 — ADR-047, ADR-048) → 최신 공지 하나(있을 때만, 여러 개면 "공지 모두 보기") → 위치 & 바로 연결(지도 · 주소 · 전화하기. 지도는 가게의 좌표가 있으면 그 자리에 바로 그리고, 없으면 주소로 자리를 찾는다 — ADR-041) → 오늘 이웃들의 제보(한 카드에 흐린 눈 오소리 한 마리, 제보마다 시각 · 무엇을 봤는지 · "나도 봤어요", 끝난 제보는 확인 결과. 새 것부터 세 건씩, 넘으면 옆으로 넘겨 본다 — ADR-048). **정보:** 소개글(있을 때만) → 대표 메뉴 & 가격 → 전화번호 → 옥천신문 기사. **공지:** 지금까지 올린 공지(한 카드 안의 목록, 네 개 + "공지 더 보기", 누르면 글 화면). 어느 탭에서나 아래에 제보 버튼. 소식 글 · 큰 팻말 · 공감 · 주민 댓글은 없다 (ADR-020, ADR-025, ADR-036, ADR-047, ADR-048) | 주민·이웃 |
| `/stores/[id]/posts/[postId]` | 사장님이 쓴 글(가게 소식 · 공지) 하나 — 동네이야기의 글과 같은 모양(아래 `/news/[id]` 줄): 머리에 뒤로 · "사장님 소식" · 점 세 개 메뉴(가게를 고칠 수 있는 사람에게만: 수정 · 삭제). 한 칸 안에 가게 이름 · 올린 때 → 글(첫 줄이 제목)과 사진 → 공감(엄지) · 댓글 수 → "가게 보기" 버튼(왼쪽에 맞춘 작은 버튼: 동그란 가게 사진 · 가게 보기 · 꺾쇠, 연한 초록 1px 선. 가게 이름은 다시 적지 않는다) → 얇은 선 → 댓글. 화면 아래에 붙은 댓글 칸 (ADR-025, ADR-035, ADR-039, ADR-040) | 주민 |
| `/stores/[id]/posts/[postId]/edit` | 사장님 소식 글 하나 고치기 — 저장·취소하면 들어온 화면으로 돌아간다. 가게를 고칠 수 없으면 글 화면으로 돌려보냄 (ADR-025) | 사장님·관리자 |
| `/news/[id]` · `/news/[id]/edit` · `/write/story` | 동네이야기(주민 글) 하나: 머리에 뒤로 · "동네이야기" · (내 글이면) 점 세 개 메뉴. 한 칸 안에 글쓴이("익명" 또는 고른 닉네임) · 올린 때 → 제목(없으면 내용부터) · 내용 · 사진 → 공감(엄지) · 댓글 수, 고친 글에는 "수정됨". 글과 댓글 사이에만 얇은 선(안쪽 여백에 맞춘 1px). 그 아래 "댓글 N개"(글의 댓글 수와 같은 수) → 오래된 순으로 처음 다섯 개, 더 있으면 목록 아래의 "댓글 N개 더 보기"(누르면 나머지가 그 아래에 이어지고 보던 자리는 그대로). 댓글마다 카드나 선을 두지 않고 여백으로 나눈다(댓글 사이 24px). 이름과 올린 때는 한 줄("익명1 · 34분 전"), 이름은 글마다 "익명1, 익명2 …"(같은 사람은 같은 번호), 글쓴이는 초록색 "익명(글쓴이)"(닉네임으로 쓴 글이면 "닉네임(글쓴이)"), 그 가게 사장님만 가게 사진 · 가게 이름 · "사장님". 내용 아래에 좋아요와 "답글", 내 댓글에는 이름 줄 끝 점 세 개 메뉴에 삭제. 답글은 한 단계이고 접혀 있다가 "답글 N개 보기"로 모두 펼치고 "답글 접기"로 접는다(24px 들여 쓰고 답글 사이 16px, 잇는 선 없음). 지운 댓글은 답글이 남아 있을 때만 "지운 댓글이에요". 댓글 칸은 화면 아래에 붙어 있고(내 그림 · 글 칸 · 남기기) 쓰는 만큼 위로 늘어난다(네 줄까지, 그 뒤로는 칸 안에서 스크롤. 지우면 줄고 보내면 한 줄로). 맨 아래까지 내려가 있을 때 칸이 커지면 화면도 따라 내려가 마지막 댓글이 가려지지 않는다. "답글"을 누르면 그 칸이 답글 칸이 되고 누구에게 답하는지 칸 위에 보인다(✕ 로 그만둔다). 댓글을 남기면 방금 남긴 댓글이 보이게 목록 끝으로 옮긴다. 로그인하지 않았으면 그 자리에 카카오 로그인 버튼 · 내 글 고치기(글쓴이만: 제목 · 내용 · 사진. 작성자 표시는 바꾸지 못한다) · 쓰기(문서처럼 쓰는 한 칸: 제목 "제목 (선택)" → 얇은 선 → 내용 "우리 동네 이야기를 자유롭게 나눠 보세요."(테두리 없이, 쓰는 만큼 늘어남, 500자) → 사진 줄("사진 추가" · "0 / 500") → 작성자 표시 "익명으로 작성(기본값) / 개인 닉네임으로 작성"(줄마다 아래에 글에 보일 이름) → 안내문(늘 모두 보임) → 올리기(내용 맨 아래, 화면에 붙이지 않는다). 가게 이름으로 쓰는 글은 여기서 쓰지 않고 가게 소식·공지로 쓴다) (ADR-012, ADR-025, ADR-035, ADR-037, ADR-039, ADR-040) | 주민 · 글쓴이 |
| `/owner` | 내 공간 — 로그인 전에는 카카오 로그인. 로그인하면 프로필 카드(사진 · 이름 · 닉네임 · "내 정보 관리". 카드 전체를 누르면 내 정보로 가고, 사는 곳·전화번호는 적지 않는다. ADR-029), 메뉴 목록(내 가게 · 소식·공지 올리기 · 가게 캘린더 · 가게 정보 고치기 · 즐겨찾는 가게 · 옥천신문 보관함 · 알림), 선 아래에 가로를 다 쓰는 로그아웃 버튼. 로그아웃은 확인 창(취소 / 로그아웃)을 거치고, 늦어질 때만 스피너, 실패하면 다시 시도, 끝나면 비로그인 홈을 통째로 새로 받는다 (ADR-014, ADR-027). 가게가 있는 사장님이 처음 열면 한 번만 가게 캘린더 체험(캘린더 메뉴 → 기간 → 휴무 → 저장하기), 내 가게 화면에 처음 들어가면 외출 알리기 체험(외출 중 → 돌아올 시간 → 알리기). 소통광장은 로그인한 사람에게 동네이야기 쓰기 체험. 체험은 연습이라 실제로 올리거나 저장하지 않음 (ADR-045) | 주민 · 사장님 |
| `/owner/store` | 내 가게 — 오늘의 가게 상태(영업 중 · 오늘 휴무. 오늘 알린 것이 없으면 등록한 영업시간으로 계산한 영업중 · 영업 전 · 쉬는 시간 · 영업종료를 그대로 보여 주고 자동으로 바뀐다고 알린다 — ADR-033) → 오늘 소식(여섯 버튼: 오늘 일찍 열어요 · 오늘 늦게 열어요 · 잠깐 쉬어요 · 재료 소진 · 외출 중 · 오늘 일찍 닫아요. 누르면 바로 방송, 켜진 버튼을 다시 누르면 취소 — ADR-038) → 다가오는 일정 → 내가 올린 소식(한 카드 안의 목록: 공지 먼저 · 그다음 소식, 네 개 + "소식 더 보기". 고치기는 그 글만 고치는 화면으로, 지우기 — ADR-036) → 휴대폰 알림 받기. 소식 올리기·캘린더·가게 정보 고치기는 내 공간 메뉴에서 (ADR-025) | 사장님 |
| `/owner/favorites` | 내 공간 → 즐겨찾는 가게 — 별을 누른 가게들을 가게 칸으로 모아 본다 (ADR-024) | 주민 |
| `/owner/bookmarks` | 내 공간 → 옥천신문 보관함 — 소통광장에서 담은 옥천신문 기사를 새로 담은 순서로. 카드는 소통광장과 같고(올라온 날 · 제목 · 줄거리 · 보관함 단추), 누르면 옥천신문 원문. 5일이 지난 기사도 남아 있다 (ADR-034) | 로그인한 주민 |
| `/alerts` | 받은 알림 — 위에 알림 켜기·끄기 카드, 그 아래 "안 읽은 알림 N개"와 "모두 읽음", 오늘 · 이번 주 · 이전으로 묶은 알림. 알림마다 종류 아이콘(별 · 시계 · 확성기 · 말풍선), 제목과 같은 줄 오른쪽 위에 온 시각, 안 읽은 알림은 옅은 바탕 + 굵은 제목. 할 일이 남은 오픈 시간 확인에만 "영업 상태 설정 ›"(이 알림은 2026-12-01부터 새로 보내지 않는다. 전에 받은 것만 30일 동안 남는다 — ADR-033) (ADR-013, ADR-030) | 로그인한 주민 · 사장님 |
| `/owner/profile` | 내 정보 등록·고치기 — 이름 · 닉네임 · 사는 곳 · 전화번호, 그 아래 "가게를 등록할 것입니까?"(예 · 아니요). 아니요면 내 공간에 가게 등록하기가 보이지 않는다 (ADR-014, ADR-019) | 로그인한 주민 |
| `/owner` (연결 전) | 사장님 코드 입력(글자 버튼 + 숫자 5자리) | 사장님 |
| `/owner/register` | 처음 가게 등록 (7구역). 주소를 적으면(칸에서 나올 때 · "카카오에서 주소 찾기"로 고를 때 · 저장할 때) 카카오 주소 검색으로 가게의 좌표를 찾아 함께 저장한다. 번지까지 맞지 않아 못 찾으면 주소 칸 아래에 "이 주소로는 가게의 정확한 위치를 찾지 못했어요 …"라고 알리고, 저장은 좌표 없이 그대로 된다 (ADR-041) | 사장님 |
| `/owner/edit` · `/owner/news` · `/owner/calendar` | 가게 수정(`#photos` 로 사진 칸에 바로. 주소의 좌표는 등록 화면과 같이 찾아 저장한다 — ADR-041) · 소식·공지 쓰기(제목(선택)과 내용을 따로 받고 "첫 줄이 제목"인 한 글로 저장한다 — ADR-037. 고치기는 `/stores/[id]/posts/[postId]/edit`) · 가게 캘린더(날짜 기간 → 유형 → 저장하기, 등록된 일정 고치기·지우기. ADR-015). 예전 `/owner/closure`는 캘린더로 보낸다. 저장·올리기 버튼은 버튼 안에서 처리 중 → 완료로 바뀌고(화면을 가리는 로딩 창 없음), 소식·공지를 올리면 소통광장의 사장님 소식 줄로 간다 (ADR-028, ADR-039) | 사장님 |
| `/admin` | 옥천신문 — 탭: 사장님 코드 / 게시물 / 엇갈림·무응답 / 대리 등록 / 가게 관리 / 지표. 이용자 정보 → 가게 정보에서 가게에 옥천신문 기사를 붙이고 뗀다 (ADR-020). 대리 등록의 주소 칸 아래에 "도로명 주소를 번지까지 적어 주세요 …" 안내가 있고, 등록할 때 주소의 좌표를 함께 저장한다. 정확한 위치를 못 찾으면 등록은 하고 그렇다고 알린다 (ADR-041) | 관리자 |
| `/ut/[slug]` | 사용자 테스트용 가상 안내 두 쪽(`winter-reading` 가상 프로그램 · `winter-market` 가상 주말 행사) — 사용자 테스트 사이트(환경변수 `NEXT_PUBLIC_USERTEST_ORIGIN` 이 있는 사이트)에서만 열리고 운영에서는 없는 주소(404). 소통광장 배너에서 새 창으로 열리는, 앱 화면(머리 · 아래 탭)이 붙지 않는 혼자 서는 쪽이다. "옥!소리로 돌아가기" → "가상" 고지 → 제목 → 소개 → 항목(일시 · 장소 · 비용 …) → 안내 → "옥!소리로 돌아가기". 신청 · 결제 · 연락처 · 지도 · 입력 칸은 없고 링크는 돌아가기(`/news`)뿐, 검색에 잡히지 않게 한다 (ADR-046) | 테스트 참여자 |

**화면을 받아 오는 동안 (ADR-031):** 내 공간(`/owner`)과 그 하위 화면(`/owner/profile` · `/owner/store` · `/owner/register` · `/owner/news` · `/owner/calendar` · `/owner/edit` · `/owner/favorites` · `/owner/bookmarks` · `/alerts`)과 `/stores`, `/stores/[id]`로 들어갈 때는 그 화면의 모양을 닮은 뼈대(`components/Skeleton.tsx`의 `PageSkeleton`, 목록형 · 상세형 · 입력형)를 보여 준다. 화면마다 그 폴더의 `loading.tsx`가 그리고, 링크를 누르자마자는 `NavLoading`이 같은 뼈대를 먼저 띄운다. 어느 화면에 뼈대가 있는지는 `lib/skeleton.ts` 한 곳에 적는다. 그 밖의 화면으로 갈 때는 오소리 로딩 창이다. `/stores`와 `/stores/[id]`의 파일은 묶음 폴더 `app/stores/(list)` · `app/stores/[id]/(detail)`에 있다(주소는 그대로. 뼈대가 글 화면에 물려지지 않게). 내 공간도 같은 까닭으로 `app/owner/(home)`에 있다 — 아래 탭 줄에서 내 공간으로 갈 때 오소리 로딩 창("오늘 소식을 모으고 있어요")이 뜨던 것을 2026-12-02 에 뼈대로 바꿨다.

### 5.3 핵심 플로우
**사장님 공지 (목표: 앱 열고 2탭)**
`/owner` → [오늘 쉬어요] → 방송됨 토스트(되돌리기) → (선택) 쪽지 입력

**이웃 제보 → 사장님 확인**
주민 `/stores/[id]` → [문 닫혀 있었어요] → "고마워요! 사장님께 물어볼게요" → 팻말 "확인 중"
→ 사장님 `/owner` 상단 카드 "이웃이 '문 닫혀 있었어요'라고 알려줬어요. 오늘 문 닫았나요? [네] [아니요]"
→ [네] → 팻말 "오늘 휴무 · 사장님 · 방금"

**옥천신문 대리 등록**
사장님 전화 → `/admin` 대리 등록 → 가게 선택 → 공지 버튼 → 출처 "옥천신문 확인"

### 5.4 사장님에게 확인 질문이 닿는 방법
MVP에 푸시 알림은 없다(brd 범위 밖). 그래서:
1. 사장님이 `/owner`를 열면 상단에 질문 카드가 보인다.
2. 30분 넘게 답이 없으면 `/admin` 무응답 목록에 올라가고, 옥천신문이 필요 시 전화로 확인한다.
3. 홈 화면 바로가기(PWA manifest) 추가를 사장님 온보딩 때 도와드린다.

---

## 6. API

데이터 읽기는 Supabase 클라이언트 + RLS로 직접, **상태가 바뀌는 쓰기는 Postgres RPC 함수**로 한 곳에 모은다(규칙 중복 방지).

| RPC | 호출자 | 하는 일 |
|---|---|---|
| `get_store_signs(category?)` | 모두 | 가게별 현재 팻말 목록 (§3.3). 줄 끝에 가게의 좌표 `lat` · `lng`(없으면 비어 있다)를 함께 준다 — 가까운 순과 거리는 화면이 손님 기기에서 계산한다 (ADR-041) |
| `get_store_detail(store_id)` | 모두 | 팻말 + 오늘 제보 목록(동의 수, 내가 동의했는지, 내 제보인지) |
| `get_today_feed(limit)` | 모두 | 오늘 생긴 팻말 알림과 임시휴무를 최신순으로 (지금 유효한지 표시). 사장님이 쓴 글(소식 · 공지)은 주지 않는다 (ADR-038) |
| `get_owner_home()` | 사장님 | 인증 상태 / 내 가게 팻말 + 현재 공지 + 확인 질문 목록 |
| `post_notice(store_id, kind, at_time?, memo?)` | owner(자기 가게), admin | 기존 유효 공지 종료 + 새 공지 생성 + 만료 시각 계산. 사장님이 아니고 admin이면 source=okcheon |
| `set_notice_memo(notice_id, memo)` | owner, admin | 현재 공지에 쪽지 붙이기/바꾸기 |
| `undo_notice(notice_id)` | 작성자 | 생성 후 5분 이내만 삭제, 밀려난 이전 공지 복원 |
| `cancel_notice(notice_id)` | owner(자기 가게), admin | 켜진 버튼을 다시 눌렀을 때: 그 알림과 같은 버튼을 이어 누른 알림을 함께 지우고, 밀려났던 앞 알림 가운데 아직 끝날 때가 안 된 것을 되살린다. 이웃 제보에 답해서 생긴 알림은 지우지 않고 끝내기만 한다 (ADR-038) |
| `end_notice(notice_id)` | owner, admin | 수동 종료 |
| `post_report(store_id, kind)` | 익명 포함 로그인 | 30분 중복 제한 확인 후 제보 생성 |
| `agree_report(report_id, on?)` | 익명 포함 로그인 | 나도 봤어요 켜기/끄기(본인 제보 불가), 동의 수 반환 |
| `answer_report(report_id, yes)` | 해당 가게 owner, admin | §3.2 규칙으로 공지 생성 + confirmed/rejected. 호출자에 따라 source owner/okcheon |
| `redeem_store_code(code)` | 익명 포함 로그인 | 사장님 코드 확인 → 이 기기를 연결. 가게가 없으면 `needs_store`. 틀리면 `{ok:false, error}` (10분 5회 제한) |
| `admin_issue_code(phone, store_id?)` | admin | 번호의 코드 조회·없으면 발급. 같은 번호 = 같은 코드 |
| `admin_reissue_code(phone)` | admin | 새 코드로 교체하고 연결된 기기 모두 끊기 |
| `register_store(..., lat?, lng?)` · `update_store_profile(..., lat?, lng?)` · `save_store_media(store, menus, photos)` | 사장님 | 가게 등록·수정·메뉴와 사진 저장. 등록 · 수정은 주소의 좌표(`p_lat` · `p_lng`)를 함께 받는다: 주소가 그대로면 좌표를 안 보내도 남고, 주소가 바뀌었는데 좌표가 없으면 옛 좌표를 지우고, 주소가 없으면 좌표도 없다. 틀린 좌표(한쪽만 · 우리나라 밖 · 위도와 경도가 뒤바뀜)는 버리고 나머지는 저장한다 (ADR-041) |
| `save_store_post(store, body, kind?, image?, post?)` · `delete_store_post(post)` | 사장님·admin | 소식·공지 쓰기·고치기·지우기 |
| `toggle_post_like(post, on?)` · `post_store_comment(store, body)` · `delete_store_comment(comment)` | 익명 포함 로그인 | 사장님 글의 공감(2026-12-01부터 동네 이야기에서 다시 쓴다, ADR-035) · 가게 화면의 주민 댓글(쓰기 · 삭제는 쓴 사람·사장님·admin. 2026-11-24부터 화면에서는 쓰지 않는다, ADR-025) |
| `post_community(body, title?, image_url?, anonymous?)` · `update_community_post(post, body, title?, image_url?)` · `delete_community_post(post)` | 카카오 로그인한 주민 | 동네 이야기 쓰기(글쓴이 이름은 "익명"이 기본이고, `anonymous = false`면 내 닉네임 — 닉네임이 없으면 익명. ADR-039. 제목은 60자까지, 사진은 내 폴더의 것만) · 고치기(글쓴이 본인만. 제목 · 내용 · 사진이 바뀌면 고친 시각 `updated_at`을 적는다) · 지우기(글쓴이·admin). 작성자 id 는 내보내지 않는다 (ADR-012, ADR-025, ADR-035) |
| `get_plaza_posts(limit?, kind?)` · `get_plaza_post(kind, post)` · `get_store_notices(store, limit?)` | 모두 | 소통광장의 글 목록(`kind` 가 `story` 면 주민 글만 · `store` 면 사장님 글만 · 없으면 함께, 새 글부터. 글쓴이 이름(주민 글은 "익명" 또는 고른 닉네임, 사장님 글은 가게 이름) · 가게 사진 `author_image` · 가게 · 공감 수 · 댓글 수 · 내 글인지) · 글 하나와 그 댓글(답글은 `parent_id`, 지운 댓글은 답글이 남아 있을 때만 내용 없이) · 가게 화면의 공지(새 글부터. 소식이 많이 쌓여도 빠지지 않는다) (ADR-035, ADR-036, ADR-039) |
| `post_plaza_comment(kind, post, body, parent?)` · `post_community_comment(post, body)` · `delete_community_comment(comment)` · `toggle_comment_like(comment, on)` | 카카오 로그인한 주민(댓글) · 익명 포함 로그인(좋아요) | 댓글 · 답글 쓰기(답글은 한 단계. 이름은 글마다 "익명1, 익명2 …" · 글쓴이 · 가게 이름이고, 번호는 글 하나씩 줄을 세워 겹치지 않게 매긴다) · 지우기(쓴 사람·admin) · 댓글 좋아요 (ADR-035) |
| `toggle_news_bookmark(article_id, on, title?, summary?, image?, published_at?)` · `get_my_news_bookmarks()` · `get_news_stats()` | 카카오 로그인한 주민(담기 · 내 보관함) · 모두(수) | 옥천신문 기사를 보관함에 담기 · 빼기(담은 사람 수를 돌려줌), 내 보관함(새로 담은 순서), 기사마다 담은 사람 수와 내가 담았는지 (ADR-034) |
| `set_temp_closure(store, start, end, reason?)` · `cancel_temp_closure(id)` | 사장님·admin | 임시휴무 잡기·취소 |
| `save_schedule(store, kind, start, end, from?, to?, note?, closure_id?, plan_ids?)` · `clear_day_plans(store, plan_ids)` | 사장님·admin | 가게 캘린더: 기간으로 일정 넣기·고치기(들어간 날 수를 돌려줌) · 묶인 일정 지우기 (ADR-015) |
| `get_my_alerts(limit?)` · `get_my_alert_count()` · `mark_alert_read(id)` · `mark_all_alerts_read()` | 로그인 | 받은 알림(최근 30일, 새것부터) · 안 읽은 수 · 읽음 처리. `get_my_alerts`는 알림마다 `kind`(favorite · open_check · report · reply · other)와 `needs_action`(할 일이 남은 가장 새 오픈 시간 확인일 때만 참: 오늘 온 알림이고 오늘 소식·임시휴무·늦게 여는 일정이 없을 때)을 함께 준다 (ADR-030) |
| `admin_list_content()` | admin | 소식·댓글 최근 50개 |
| `admin_list_community_comments(limit?)` | admin | 동네 이야기·사장님 소식에 달린 댓글 최근 100개(200까지). 이름은 화면과 같게(익명N·글쓴이·가게), 작성자 id 없음. 작성자는 `admin_reveal_community_comment_author(comment, reason)`로 사유를 남기고만 본다 (`20261204000000_admin_comments_residents.sql`) |
| `admin_list_residents()` | admin | 내 정보를 등록한 주민 + 연결된 가게 + `wants_store`(가게 등록 의사, null 은 false 로) |
| `admin_upsert_store(store_id?, name, category?, address?, regular_hours?, is_pilot?, lat?, lng?)` · `admin_register_store(name, category?, address?, regular_hours?, is_pilot?, phone?, phone_public?, lat?, lng?)` | admin | 가게 등록·수정 (store_id가 없으면 새로 등록) · 대리 등록 화면의 새 가게 등록. 좌표는 사장님의 등록 · 수정과 같은 규칙으로 받는다 (ADR-041) |
| `admin_get_queue()` | admin | 엇갈림·무응답 제보 |
| `admin_list_owner_codes()` | admin | 번호·코드·가게·연결된 기기 수 |
| `admin_metrics(from, to)` | admin | §7 지표 |
| `log_event(name, anon_id?, store_id?)` | 모두 | page_view·store_view만 (나머지 이벤트는 RPC 안에서 서버가 기록) |

- 모든 RPC는 `security definer` + 함수 안에서 권한 확인. 시간 계산은 DB에서 `now() at time zone 'Asia/Seoul'`.
- 에러 코드: `NOT_AUTHENTICATED`, `NOT_OWNER`, `NOT_ADMIN`, `NOT_FOUND`, `DUPLICATE_REPORT`, `OWN_REPORT`, `ALREADY_RESOLVED`, `UNDO_WINDOW_PASSED`, `UNDO_NOT_ALLOWED`, `INVALID_TIME`, `MEMO_TOO_LONG`, `NO_QUESTION`, `INVALID_CODE`, `TOO_MANY_ATTEMPTS` → 문구는 `lib/errors.ts`.
- 구현: `supabase/migrations/20261103000100_functions.sql`.

---

## 7. 지표 수집 (시범 운영)

| 지표 | 정의 `(가정 — 7주차 확정)` | 이벤트 |
|---|---|---|
| 공지 등록률 | 시범 기간 중 직접 공지를 1회 이상 올린 가게 수 ÷ 인증된 시범 가게 수 (+ 가게당 공지 일수) | `notice_created` (source=owner) |
| 확인 요청 응답률 | 사장님이 답한 확인 질문 ÷ 확인 질문이 생긴 제보 수 | `confirm_answered` |
| 주민 재방문율 | 시범 기간 중 2일 이상 방문한 익명 방문자 ÷ 전체 익명 방문자 | `page_view` (anon_id) |
| 공지 정확도 | 표본 현장 확인에서 앱 팻말과 실제 상태가 일치한 비율 | 수기 기록 → admin 입력 |

- 열람만 하는 주민은 로그인하지 않으므로 `page_view`의 `anon_id`는 브라우저 `localStorage`에 저장한 무작위 UUID를 쓴다. 제보 시 생기는 익명 auth uid와는 별개이며, 개인을 식별하는 값은 담지 않는다.
