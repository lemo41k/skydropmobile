import { useState } from 'react';
import { History, Package, Swords } from 'lucide-react';
import { translate } from '../../lib/i18n';
import { useAppStore } from '../../stores/useAppStore';
import { BattlesPage } from '../battles/BattlesPage';
import { BattleHistoryModal } from './BattleHistoryModal';
import { CaseBattlesPage } from './CaseBattlesPage';

type Tab = 'cases' | 'duels';
const KEY = 'skydrop_battles_hub';

/** Battles tab: the new Case Battles (default) and the untouched old skin duels side by side. */
export function BattlesHub() {
  const language = useAppStore((s) => s.language);
  const user = useAppStore((s) => s.user);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem(KEY) === 'duels' ? 'duels' : 'cases'));
  const [subview, setSubview] = useState(false);

  const choose = (t: Tab) => {
    localStorage.setItem(KEY, t);
    setSubview(false);
    setTab(t);
  };

  const items: Array<{ key: Tab; label: string; icon: typeof Swords }> = [
    { key: 'cases', label: translate(language, 'cbHubCases'), icon: Package },
    { key: 'duels', label: translate(language, 'cbHubDuels'), icon: Swords },
  ];

  return (
    <div>
      {!(tab === 'cases' && subview) && (
        <div className="px-3 sm:px-6 lg:px-8 pt-3 sm:pt-6 lg:pt-8 max-w-[1520px] mx-auto flex items-center gap-2 sm:gap-3 sm:flex-wrap">
          <div className="flex flex-1 min-w-0 sm:flex-none sm:inline-flex items-center bg-bs-bg border-2 border-bs-accent/40 rounded-2xl p-1 sm:p-1.5 gap-1 sm:gap-1.5 text-[13px] sm:text-sm font-bold shadow-[0_0_24px_-8px_var(--color-bs-accent,#3f7cea)]">
            {items.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => choose(key)}
                className={`flex-1 sm:flex-none justify-center px-2 sm:px-6 py-2.5 sm:py-3 rounded-xl flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                  tab === key ? 'bg-bs-accent text-white shadow-md' : 'text-bs-muted hover:text-bs-text hover:bg-bs-card'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
          {user && (
            <button
              onClick={() => setHistoryOpen(true)}
              className="ui-input max-sm:w-12 max-sm:h-12 max-sm:justify-center max-sm:px-0 px-4 py-3 text-sm font-semibold flex items-center gap-2 cursor-pointer hover:border-bs-line-strong shrink-0"
            >
              <History className="w-4 h-4 text-bs-accent" />
              <span className="max-sm:hidden">{language === 'ru' || language === 'uk' ? 'История' : 'History'}</span>
            </button>
          )}
        </div>
      )}
      {historyOpen && <BattleHistoryModal onClose={() => setHistoryOpen(false)} />}
      {tab === 'cases' ? <CaseBattlesPage onSubview={setSubview} /> : <BattlesPage />}
    </div>
  );
}
