// ExportService — CSV 거래내역, JSON 전체 백업·복원 검증
import { calculatePosition, sortTrades } from './calc';
import { validateData } from './store';
import type { AppData } from './types';

/** 엑셀 수식 주입 방지: 텍스트가 = + - @ 등으로 시작하면 작은따옴표를 붙인다 */
function safeText(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

function cell(v: string | number | undefined | null): string {
  if (v == null) return '';
  const s = typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6) : safeText(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const HEADER = ['종목명', '종목코드', '거래일', '같은날순서', '구분', '체결가', '수량', '수수료', '거래금액', '배분원가', '실현손익', '거래후보유수량', '거래후평단', '입력방식'];

/** 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM을 붙인 CSV */
export function toCSV(data: AppData): string {
  const lines = [HEADER.join(',')];
  const stocks = [...data.stocks].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  for (const s of stocks) {
    const trades = sortTrades(data.trades.filter((t) => t.stockId === s.id));
    const results = new Map(calculatePosition(trades).realizedPnlByTrade.map((r) => [r.tradeId, r]));
    for (const t of trades) {
      const r = results.get(t.id);
      lines.push(
        [
          cell(s.name),
          cell(s.code ?? ''),
          cell(t.date),
          cell(t.sequence + 1),
          cell(t.side === 'BUY' ? '매수' : '매도'),
          cell(t.price),
          cell(t.quantity),
          cell(t.fee),
          cell(t.price * t.quantity),
          cell(r?.allocatedCost),
          cell(r?.realizedPnl),
          cell(r?.quantityAfter),
          cell(r?.averageAfter ?? undefined),
          cell(t.source === 'KIS' ? '한투 연동' : t.source === 'OPENING' ? '보유 현황' : '직접 입력'),
        ].join(','),
      );
    }
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export interface BackupFile {
  app: 'stock-average-price-calculator';
  exportedAt: string;
  data: AppData;
}

export function toBackupJSON(data: AppData): string {
  const file: BackupFile = { app: 'stock-average-price-calculator', exportedAt: new Date().toISOString(), data };
  return JSON.stringify(file, null, 2);
}

export type ParsedBackup =
  | { ok: true; data: AppData; exportedAt?: string; stockCount: number; tradeCount: number }
  | { ok: false; errors: string[] };

/** 복원 전 검증 (형식, 중복 ID, 잘못된 종목 참조, 날짜·거래값, 초과 매도) */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, errors: ['JSON 파일을 읽을 수 없습니다. 평단노트에서 받은 백업 파일인지 확인해 주세요.'] };
  }
  // 백업 파일 형식과, 데이터만 있는 형식 모두 허용
  const obj = raw as Partial<BackupFile> & Partial<AppData>;
  const data = (obj && typeof obj === 'object' && 'data' in obj ? obj.data : obj) as AppData;
  if (obj && typeof obj === 'object' && 'app' in obj && obj.app !== 'stock-average-price-calculator') {
    return { ok: false, errors: ['평단노트 백업 파일이 아닙니다.'] };
  }
  const errors = validateData(data);
  if (errors.length) return { ok: false, errors: errors.slice(0, 5).concat(errors.length > 5 ? [`외 ${errors.length - 5}건`] : []) };
  return { ok: true, data, exportedAt: (obj as BackupFile).exportedAt, stockCount: data.stocks.length, tradeCount: data.trades.length };
}

export function backupFileName(kind: 'csv' | 'json', today: string): string {
  return kind === 'csv' ? `평단노트_거래내역_${today}.csv` : `평단노트_백업_${today}.json`;
}
