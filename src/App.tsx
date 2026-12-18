import { useState } from 'react';
import { StocksScreen } from './ui/StocksScreen';
import { CalcScreen } from './ui/CalcScreen';
import { DataScreen } from './ui/DataScreen';
import { Icon, type IconName } from './ui/Icon';

type Tab = 'stocks' | 'calc' | 'data';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'stocks', label: '종목', icon: 'list' },
  { id: 'calc', label: '계산', icon: 'calc' },
  { id: 'data', label: '데이터', icon: 'data' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('stocks');

  const go = (t: Tab) => {
    setTab(t);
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
        <p className="side-note">이 기기에만 저장됩니다. 서버로 전송하지 않습니다.</p>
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
          {tab === 'stocks' && <StocksScreen />}
          {tab === 'calc' && <CalcScreen />}
          {tab === 'data' && <DataScreen />}
          <p className="disclaimer">입력값 기준 계산 결과이며 투자 권유 또는 세금 신고용 계산이 아닙니다.</p>
        </main>
      </div>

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
