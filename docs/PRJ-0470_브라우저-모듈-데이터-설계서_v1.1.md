# PRJ-0470 브라우저 모듈·데이터 설계서 v1.1
작성일: 2026-12-18

## 아키텍처
네트워크 API가 없는 정적 웹 애플리케이션이다. 기존 'API 설계서' 명칭은 서버 API가 존재하는 것으로 오해될 수 있어 '브라우저 모듈·데이터 설계서'로 명확히 했다. 모든 모듈은 브라우저 내부에서 실행한다.

## 모듈 경계
- StockStore: 종목 CRUD, 로컬 저장소, 스키마 버전
- TradeStore: 거래 CRUD, 종목 참조 검증, 거래 정렬
- PositionCalculator: 이동평균법 수량·잔여원가·평단·실현손익
- PnlCalculator: 직접 입력 현재가 기반 평가손익·수익률
- SimulationCalculator: 추가 매수 및 목표 평단 역산
- ExportService: CSV 생성, JSON 백업·복원 검증
- UI Layer: 입력 검증 메시지, 화면 상태, 결과 표시

화면에서 계산식을 중복 구현하지 않는다. 계산 결과는 순수 계산 모듈의 반환값을 사용한다.

## 데이터 모델
Stock: id(UUID), name, code?, memo?, currentPrice?, currentPriceUpdatedAt?.
Trade: id(UUID), stockId, date(YYYY-MM-DD), sequence, side(BUY|SELL), price, quantity, fee.
가격은 0 초과, 수량은 0 초과, 수수료는 0 이상. MVP의 주식 수량은 정수 기본이며 소수점 주식은 별도 범위로 관리한다. 거래 원본을 보존하고 보유 포지션은 거래에서 재계산한다.

## 저장 규약
localStorage key는 stock-average-price-calculator:v1. 루트 객체는 schemaVersion, stocks, trades, updatedAt. 저장 전 스키마·참조 무결성을 검사한다. 버전 변경 시 명시적 마이그레이션을 수행한다. 브라우저 데이터 삭제·기기 변경 시 데이터가 사라질 수 있으므로 백업을 안내한다. 증권사 인증정보는 저장하지 않는다.

## 계산 인터페이스
calculatePosition(trades) → quantity, remainingCost, averageCost, realizedPnl, realizedPnlByTrade.
calculateUnrealized(position,currentPrice) → marketValue, unrealizedPnl, returnRate 또는 현재가 미입력 상태.
simulateBuy(position,price,quantity,fee) → additionalCost,totalQuantity,newAverageCost.
solveTargetAverage(position,targetAverage,buyPrice,fee) → 가능 여부, 정수 수량, 총액, 실제 예상 평단.
모든 계산 함수는 입력 객체를 변경하지 않는 순수 함수로 구현한다.

## 정확성·안전
내부 계산 정밀도를 유지하고 표시 단계에서만 반올림한다. 매수 수수료는 취득원가, 매도 수수료는 실현손익에 반영한다. 현재가 미입력은 0으로 대체하지 않는다. 복원 파일은 크기·JSON·스키마·중복 ID·참조·거래값 검증 후 적용한다. 사용자 입력 데이터는 출력 시 escape한다.
