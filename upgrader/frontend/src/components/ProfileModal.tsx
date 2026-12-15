import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Link2, Ticket, Users, X } from 'lucide-react';
import { apiFetch, formatCoins, setStoredToken } from '../api/client';
import { LANGUAGES, type Language, translate } from '../lib/i18n';
import { CURRENCIES, type Currency, useAppStore } from '../stores/useAppStore';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

interface ReferralStats {
  referral_code: string;
  invited_count: number;
  referral_earnings: number;
  referral_claimable: number;
  has_referrer: boolean;
}

export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { user, setUser, currency, setCurrency, language, setLanguage } = useAppStore();
  const [tradeUrl, setTradeUrl] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [refInput, setRefInput] = useState('');
  const [refStats, setRefStats] = useState<ReferralStats | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const loadRefStats = () => {
    apiFetch<ReferralStats>('/referrals/stats')
      .then(setRefStats)
      .catch(() => {});
  };

  useEffect(() => {
    if (open && user) {
      setTradeUrl(user.trade_url || '');
      setMsg(null);
      loadRefStats();
    }
  }, [open, user?.id]);

  if (!open || !user) return null;

  const handleSaveTradeUrl = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ trade_url: string }>('/users/me/trade-url', {
        method: 'PATCH',
        body: JSON.stringify({ trade_url: tradeUrl }),
      });
      setUser({ ...user, trade_url: res.trade_url });
      setMsg({ text: 'Steam Trade URL saved', ok: true });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : 'Invalid Trade URL', ok: false });
    } finally {
      setSaving(false);
    }
  };

  const handleRedeemPromo = async () => {
    if (!promoCode.trim()) return;
    setMsg(null);
    try {
      const res = await apiFetch<{
        promo_type: 'balance' | 'deposit_bonus';
        value: number;
        balance: number;
        pending_deposit_bonus_pct: number;
      }>('/promos/redeem', {
        method: 'POST',
        body: JSON.stringify({ code: promoCode.trim() }),
      });
      setUser({
        ...user,
        balance: res.balance,
        pending_deposit_bonus_pct: res.pending_deposit_bonus_pct,
      });
      setPromoCode('');
      setMsg({
        text:
          res.promo_type === 'balance'
            ? `Promo applied: +${formatCoins(res.value)} added to balance`
            : `Promo applied: +${res.value}% bonus on your next deposit`,
        ok: true,
      });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : 'Invalid promo code', ok: false });
    }
  };

  const handleApplyRef = async () => {
    if (!refInput.trim()) return;
    setMsg(null);
    try {
      const res = await apiFetch<{ referred_by: string; pending_deposit_bonus_pct: number }>(
        '/referrals/apply',
        { method: 'POST', body: JSON.stringify({ code: refInput.trim() }) }
      );
      setUser({ ...user, pending_deposit_bonus_pct: res.pending_deposit_bonus_pct });
      setRefInput('');
      loadRefStats();
      setMsg({ text: `Linked to ${res.referred_by} (+5% deposit bonus!)`, ok: true });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : 'Invalid referral code', ok: false });
    }
  };

  const handleClaimRef = async () => {
    try {
      const res = await apiFetch<{ claimed: number; balance: number }>('/referrals/claim', {
        method: 'POST',
      });
      setUser({ ...user, balance: res.balance });
      loadRefStats();
      setMsg({ text: `Claimed +${formatCoins(res.claimed)} from referrals`, ok: true });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : 'Nothing to claim', ok: false });
    }
  };

  const refLink = refStats
    ? `${window.location.origin}/?ref=${refStats.referral_code}`
    : '';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="ui-card w-full max-w-lg p-4 sm:p-6 space-y-4 animate-fade-up max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={user.avatar_url}
              alt={user.username}
              className="w-11 h-11 rounded-full object-cover border border-bs-line"
            />
            <div>
              <div className="text-base font-semibold text-bs-text">{user.username}</div>
              <div className="text-xs text-bs-muted font-mono">SteamID: {user.steam_id}</div>
            </div>
          </div>
          <button onClick={onClose} className="text-bs-muted hover:text-bs-text cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Currency & Language Preferences */}
        <div className="rounded-xl border border-bs-line bg-bs-bg/60 p-3.5 space-y-2.5">
          <div className="text-xs font-semibold text-bs-text flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-bs-accent" />
            <span>{translate(language, 'preferences')}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-bs-muted block mb-1">
                {translate(language, 'currency')}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="ui-input w-full px-2.5 py-2 text-xs"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-bs-muted block mb-1">
                {translate(language, 'language')}
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="ui-input w-full px-2.5 py-2 text-xs"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Promo Code */}
        <div className="rounded-xl border border-bs-line bg-bs-bg/60 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-bs-text flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 text-bs-accent" />
              <span>Promo code</span>
            </span>
            {(user.pending_deposit_bonus_pct ?? 0) > 0 && (
              <span className="px-2 py-0.5 rounded bg-bs-accent/15 text-bs-accent text-[11px] font-semibold">
                +{user.pending_deposit_bonus_pct}% deposit active
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Enter promo code…"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              className="ui-input flex-1 px-3 py-2 text-xs font-mono uppercase"
            />
            <button
              onClick={handleRedeemPromo}
              disabled={!promoCode.trim()}
              className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-xs font-semibold cursor-pointer"
            >
              Apply
            </button>
          </div>
        </div>

        {/* Referral System */}
        {refStats && (
          <div className="rounded-xl border border-bs-line bg-bs-bg/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-bs-text flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-bs-accent" />
                <span>Referrals (1% of wagers)</span>
              </span>
              <span className="text-bs-muted">
                Invited: <strong className="text-bs-text">{refStats.invited_count}</strong>
              </span>
            </div>

            <div className="flex gap-2">
              <input
                readOnly
                value={refLink}
                className="ui-input flex-1 px-2.5 py-1.5 text-[11px] font-mono text-bs-muted"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(refLink);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="ui-input px-3 py-1.5 flex items-center gap-1 text-xs cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-bs-accent" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-bs-muted">
                Claimable:{' '}
                <strong className="text-bs-text">{formatCoins(refStats.referral_claimable)}</strong>{' '}
                <span className="text-bs-dim">(Total {formatCoins(refStats.referral_earnings)})</span>
              </span>
              <button
                onClick={handleClaimRef}
                disabled={refStats.referral_claimable <= 0}
                className="px-3 py-1 rounded-lg bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-[11px] font-semibold cursor-pointer"
              >
                {translate(language, 'claim')}
              </button>
            </div>

            {!refStats.has_referrer && (
              <div className="flex gap-2 pt-1 border-t border-bs-line/60">
                <input
                  type="text"
                  placeholder="Friend's referral code (+5% deposit)…"
                  value={refInput}
                  onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                  className="ui-input flex-1 px-2.5 py-1.5 text-[11px] font-mono uppercase"
                />
                <button
                  onClick={handleApplyRef}
                  disabled={!refInput.trim()}
                  className="ui-input px-3 py-1.5 text-xs text-bs-accent cursor-pointer"
                >
                  Link
                </button>
              </div>
            )}
          </div>
        )}

        {/* Steam Trade URL */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label className="text-bs-muted font-medium flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-bs-accent" />
              <span>Steam Trade URL</span>
            </label>
            <a
              href="https://steamcommunity.com/id/me/tradeoffers/privacy#trade_offer_access_url"
              target="_blank"
              rel="noreferrer"
              className="text-bs-accent hover:text-bs-accent-hi flex items-center gap-1"
            >
              <span>{translate(language, 'findUrl')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <input
            type="url"
            placeholder="https://steamcommunity.com/tradeoffer/new/?partner=...&token=..."
            value={tradeUrl}
            onChange={(e) => setTradeUrl(e.target.value)}
            className="ui-input w-full px-3 py-2.5 text-xs font-mono"
          />

          <p className="text-[11px] text-bs-dim">{translate(language, 'tradeUrlHint')}</p>
        </div>

        {msg && (
          <div
            className={`text-xs rounded-xl px-3 py-2 border ${
              msg.ok
                ? 'bg-bs-accent/10 border-bs-accent/30 text-bs-accent'
                : 'bg-bs-fail/10 border-bs-fail/30 text-bs-fail'
            }`}
          >
            {msg.text}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            onClick={() => {
              setStoredToken(null);
              setUser(null);
              onClose();
            }}
            className="sm:hidden mr-auto px-4 py-2 rounded-xl border border-bs-fail/40 text-bs-fail text-xs font-medium cursor-pointer"
          >
            {language === 'ru' || language === 'uk' ? 'Выйти' : 'Log out'}
          </button>
          <button
            onClick={onClose}
            className="ui-input px-4 py-2 text-bs-muted hover:text-bs-text cursor-pointer"
          >
            {translate(language, 'close')}
          </button>
          <button
            onClick={handleSaveTradeUrl}
            disabled={saving || !tradeUrl.trim()}
            className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-xs font-semibold cursor-pointer"
          >
            {saving ? translate(language, 'saving') : translate(language, 'saveTradeUrl')}
          </button>
        </div>
      </div>
    </div>
  );
}
