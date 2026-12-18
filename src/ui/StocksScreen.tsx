import { Icon } from './Icon';

export function StocksScreen() {
  return (
    <section>
      <div className="eyebrow">PORTFOLIO</div>
      <h1 className="heading">내 종목</h1>

      <div className="card summary">
        <Metric label="보유 종목" value="0개" />
        <Metric label="총 매입원가" value="0원" />
        <Metric label="평가손익" value="—" hint="현재가 미입력" />
        <Metric label="실현손익" value="0원" />
      </div>

      <div className="card empty">
        <div className="empty-icon">
          <Icon name="list" size={28} />
        </div>
        <h2 className="section-title">아직 등록한 종목이 없어요</h2>
        <p className="muted">종목을 추가하고 매수·매도 기록을 입력하면 평단과 손익을 계산해 드립니다.</p>
        <button className="btn primary" disabled aria-describedby="stage-note">
          <Icon name="plus" size={18} /> 종목 추가
        </button>
        <p id="stage-note" className="stage-note">
          2단계에서 연결됩니다
        </p>
      </div>
    </section>
  );
}

export function Metric({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="metric">
      <small>{label}</small>
      <strong className={tone}>{value}</strong>
      {hint && <span className="metric-hint">{hint}</span>}
    </div>
  );
}
