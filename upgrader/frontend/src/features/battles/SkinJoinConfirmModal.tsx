import { useState } from 'react';
import type { ReactNode } from 'react';
import { formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { translate } from '../../lib/i18n';
import { useAppStore } from '../../stores/useAppStore';
import type { Battle } from '../../types';
import { Modal } from '../casebattles/parts';

interface Props {
  battle: Battle;
  onClose: () => void;
  /** should throw on error, the modal shows the message */
  onConfirm: () => Promise<void>;
}

/** "Confirm entry" dialog for skin battles: nothing is charged until the player presses the button. */
export function SkinJoinConfirmModal({ battle, onClose, onConfirm }: Props) {
  const { user, language } = useAppStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const balance = user?.balance ?? 0;
  const after = balance - battle.entry_price;
  const enough = after >= -0.0001;

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  };

  return (
    <Modal onClose={busy ? () => {} : onClose}>
      <div className="text-base font-semibold text-bs-text">{translate(language, 'cbConfirmEntryTitle')}</div>
      <div className="text-xs text-bs-muted">
        Battle #{battle.id} · {battle.max_players} {translate(language, 'players').toLowerCase()} ·{' '}
        {translate(language, 'lowestRollWins')}
      </div>
      <div className="rounded-xl border border-bs-line bg-bs-bg divide-y divide-bs-line text-[12px]">
        <Row label={translate(language, 'cbEntry')}>
          <Coin className="w-3.5 h-3.5" /> {formatCoins(battle.entry_price)}
        </Row>
        <Row label={translate(language, 'cbYourBalance')}>
          <Coin className="w-3.5 h-3.5" /> {formatCoins(balance)}
        </Row>
        <Row label={translate(language, 'cbBalanceAfter')}>
          <span className={enough ? '' : 'text-bs-fail'}>
            <Coin className="w-3.5 h-3.5 inline mr-1" />
            {formatCoins(Math.max(0, after))}
          </span>
        </Row>
      </div>
      <p className="text-[11px] text-bs-muted leading-relaxed">{translate(language, 'sbConfirmEntryText')}</p>
      {!enough && <div className="text-[12px] text-bs-fail">{translate(language, 'cbNotEnough')}</div>}
      {error && <div className="text-[12px] text-bs-fail">{error}</div>}
      <div className="flex gap-2">
        <button
          onClick={onClose}
          disabled={busy}
          className="flex-1 py-2.5 rounded-xl border border-bs-line bg-bs-bg hover:border-bs-line-strong text-bs-text text-xs font-medium cursor-pointer disabled:opacity-50"
        >
          {translate(language, 'cbCancel')}
        </button>
        <button
          onClick={confirm}
          disabled={busy || !enough}
          className="flex-1 py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
        >
          {busy ? '…' : translate(language, 'cbConfirmBtn')}
        </button>
      </div>
    </Modal>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-3.5 py-2.5">
      <span className="text-bs-muted">{label}</span>
      <span className="flex items-center gap-1 font-semibold text-bs-text tabular-nums">{children}</span>
    </div>
  );
}
