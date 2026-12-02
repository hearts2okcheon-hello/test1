-- 오늘 소식 버튼에 두 가지를 더한다 (ADR-038, 2026-12-02 팀 요청 · 사용자 승인)
--   early_open  오늘 일찍 열어요 (몇 시에 여는지 고를 수 있다)
--   break       잠깐 쉬어요     (몇 시까지 쉬는지 고를 수 있다. 외출 중과 같은 방식)
-- 새 값은 이 변경이 끝난 뒤부터 쓸 수 있어서, 값을 쓰는 함수들은 다음 파일(20261202010000)에서 고친다
alter type notice_kind add value if not exists 'early_open';
alter type notice_kind add value if not exists 'break';
