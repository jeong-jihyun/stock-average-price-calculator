// 표시 단계 전용 포맷터 (내부 계산 정밀도는 유지)

const wonFmt = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const qtyFmt = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 6 });
const pctFmt = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const MINUS = '−';

export function won(n: number): string {
  const r = Math.round(n);
  return (r < 0 ? MINUS : '') + wonFmt.format(Math.abs(r)) + '원';
}

/** 부호를 항상 붙이는 손익 표기 (색상만으로 구분하지 않음) */
export function signedWon(n: number): string {
  const r = Math.round(n);
  if (r === 0) return '0원';
  return (r > 0 ? '+' : MINUS) + wonFmt.format(Math.abs(r)) + '원';
}

export function signedPct(n: number): string {
  const r = Math.round(n * 100) / 100;
  if (r === 0) return '0.00%';
  return (r > 0 ? '+' : MINUS) + pctFmt.format(Math.abs(r)) + '%';
}

export function qty(n: number): string {
  return qtyFmt.format(n) + '주';
}

export function tone(n: number): 'positive' | 'negative' | 'neutral' {
  const r = Math.round(n);
  return r > 0 ? 'positive' : r < 0 ? 'negative' : 'neutral';
}

export function toneLabel(n: number): string {
  const t = tone(n);
  return t === 'positive' ? '이익' : t === 'negative' ? '손실' : '변동 없음';
}
