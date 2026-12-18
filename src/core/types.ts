// 브라우저 모듈·데이터 설계서 v1.1 데이터 모델

export type Side = 'BUY' | 'SELL';

export interface Stock {
  id: string;
  name: string;
  code?: string;
  memo?: string;
  currentPrice?: number;
  currentPriceUpdatedAt?: string; // ISO 일시
}

export interface Trade {
  id: string;
  stockId: string;
  date: string; // YYYY-MM-DD
  sequence: number; // 같은 날짜 내 순서
  side: Side;
  price: number;
  quantity: number; // 소수점 주식 허용
  fee: number;
}

export interface AppData {
  schemaVersion: 1;
  stocks: Stock[];
  trades: Trade[];
  updatedAt: string;
}

export interface TradeResult {
  tradeId: string;
  /** 매도일 때만 값이 있음 */
  realizedPnl?: number;
  allocatedCost?: number;
  /** 거래 직후 상태 */
  quantityAfter: number;
  costAfter: number;
  averageAfter: number | null;
}

export interface Position {
  quantity: number;
  remainingCost: number;
  /** 보유 수량이 0이면 null */
  averageCost: number | null;
  realizedPnl: number;
  totalBuyAmount: number;
  totalSellAmount: number;
  realizedPnlByTrade: TradeResult[];
}

export type Unrealized =
  | { status: 'NO_PRICE' }
  | { status: 'NO_POSITION' }
  | { status: 'OK'; currentPrice: number; marketValue: number; unrealizedPnl: number; returnRate: number };
