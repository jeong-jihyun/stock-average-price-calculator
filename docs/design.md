# 설계 요약 · 주식 평단가·추가 매수 계산기 (PRJ-0470)

- 한 줄: 매수 기록으로 평단가·손익을 계산하고, 추가 매수 시 평단이 어떻게 바뀌는지 미리 보여주는 계산기(시세 연동 없음)
- 사용자: 개인 투자자, 투자 초보
- 화면 흐름: 종목 목록 → 종목 상세 → 추가 매수 시뮬레이션 → 목표 평단 역산
- 범위 밖: 실시간 시세·증권사 연동, 세금 신고용 계산(양도세 등), 매수·매도 추천
- 강조색: `#C2410C` (나머지는 회색 계열)

## 핵심 모듈
- `applyTrade(pos, trade)` → 새 보유 상태 (매수: 원가 누적 / 매도: 수량만 줄고 평단 유지)
- `position(trades)` → {qty, avg, cost} (날짜순 applyTrade)
- `pnl(pos, price)` → {value, profit, rate} (수익률 = 손익 ÷ 매입금액)
- `simulate(pos, price, qty)` → {newAvg, need} (수수료율 반영)
- `qtyForTarget(pos, target, price)` → 필요 수량(올림) (price ≥ target 이면 null)

## 데이터
- **Stock**: id, name, code?, memo, currentPrice?
- **Trade**: id, stockId, date, side(BUY|SELL), price, qty, fee

## 위험
- 투자 조언으로 오해 → 모든 결과 화면에 '계산 도구이며 투자 권유가 아님' 표시
- 소수점·반올림 오차 → 원 단위 반올림 규칙 명시, 내부 계산은 소수 유지
- 매도 후 평단 처리 방식 차이 → 이동평균법(매도해도 평단 유지)으로 고정하고 설명

작성: 2026-12-18, 이미지 없이 문서·HTML만 포함.
