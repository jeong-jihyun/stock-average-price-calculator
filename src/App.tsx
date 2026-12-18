import { useState } from 'react';
import { StoreProvider, useStore } from './useAppData';
import { StocksScreen } from './ui/StocksScreen';
import { CalcScreen } from './ui/CalcScreen';
import { DataScreen } from './ui/DataScreen';
import { KisScreen } from './ui/KisScreen';
import { Icon, type IconName } from './ui/Icon';

type Tab = 'stocks' | 'calc' | 'connect' | 'data';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'calc', label: '계산', icon: 'calc' },
  { id: 'stocks', label: '종목', icon: 'list' },
  { id: 'connect', label: '연동', icon: 'link' },
  { id: 'data', label: '데이터', icon: 'data' },
];

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}

function Shell() {
  const { loadError, toast, data } = useStore();
  // 기록이 없으면 바로 계산할 수 있게 계산 화면부터 보여준다
  const [tab, setTab] = useState<Tab>(() => (data.stocks.length ? 'stocks' : 'calc'));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [calcStockId, setCalcStockId] = useState<string | null>(null);

  const go = (t: Tab) => {
    setTab(t);
    if (t === 'stocks') setSelectedId(null);
    window.scrollTo(0, 0);
  };

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="주요 메뉴">
        <div className="brand">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          <span>평단노트</span>
        </div>
        <nav>
          {TABS.map((t) => (
            <button key={t.id} className={'side-item' + (tab === t.id ? ' active' : '')} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
              <Icon name={t.icon} />
              {t.label}
            </button>
          ))}
        </nav>
        <p className="side-note">거래 기록은 이 기기에만 저장됩니다. 서버에는 보관하지 않습니다.</p>
      </aside>

      <div className="content">
        <header className="topbar">
          <div className="brand">
            <img src="/favicon.svg" alt="" width={24} height={24} />
            <span>평단노트</span>
          </div>
          <span className="pill">기기에 저장</span>
        </header>

        <main className="main">
          {loadError && (
            <div className="banner-error" role="alert">
              {loadError}
            </div>
          )}
          {tab === 'stocks' && (
            <StocksScreen
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id);
                window.scrollTo(0, 0);
              }}
              onCalc={(id) => {
                setCalcStockId(id);
                go('calc');
              }}
            />
          )}
          {tab === 'calc' && (
            <CalcScreen
              key={calcStockId ?? 'none'}
              initialStockId={calcStockId}
              onSaved={(id) => {
                setSelectedId(id);
                setTab('stocks');
                window.scrollTo(0, 0);
              }}
            />
          )}
          {tab === 'connect' && <KisScreen onDone={() => go('stocks')} />}
          {tab === 'data' && <DataScreen />}
          <p className="disclaimer">입력값 기준 계산 결과이며 투자 권유 또는 세금 신고용 계산이 아닙니다.</p>
        </main>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      <nav className="tabbar" aria-label="주요 메뉴">
        {TABS.map((t) => (
          <button key={t.id} className={'tab' + (tab === t.id ? ' active' : '')} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
