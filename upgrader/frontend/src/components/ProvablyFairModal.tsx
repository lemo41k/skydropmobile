import { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, X } from 'lucide-react';
import { apiFetch } from '../api/client';
import { translate } from '../lib/i18n';
import { useAppStore } from '../stores/useAppStore';

interface PfData {
  active: {
    server_seed_hash: string | null;
    client_seed: string | null;
    nonce: number;
  };
  history: Array<{
    server_seed: string;
    server_seed_hash: string;
    client_seed: string;
    nonce: number;
    revealed_at: string | null;
  }>;
}

export function ProvablyFairModal() {
  const { pfModalOpen, setPfModalOpen, user, language } = useAppStore();
  const [data, setData] = useState<PfData | null>(null);
  const [clientSeed, setClientSeed] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    if (!user) return;
    try {
      const res = await apiFetch<PfData>('/provably-fair/current');
      setData(res);
      setClientSeed(res.active.client_seed || '');
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (pfModalOpen && user) {
      load();
    }
  }, [pfModalOpen, user]);

  if (!pfModalOpen) return null;

  const handleSaveClientSeed = async () => {
    try {
      await apiFetch('/provably-fair/client-seed', {
        method: 'POST',
        body: JSON.stringify({ client_seed: clientSeed }),
      });
      setMsg('Client seed updated');
      load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'Error');
    }
  };

  const handleRotate = async () => {
    try {
      const res = await apiFetch<{ revealed_server_seed: string | null }>('/provably-fair/rotate', {
        method: 'POST',
      });
      setMsg(
        res.revealed_server_seed
          ? `Previous server seed revealed: ${res.revealed_server_seed.slice(0, 16)}...`
          : 'New server seed generated'
      );
      load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'Error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="ui-card w-full max-w-lg p-6 space-y-4 animate-fade-up">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-bs-text font-semibold text-base">
            <ShieldCheck className="w-5 h-5 text-bs-accent" />
            <span>{translate(language, 'provablyFair')}</span>
          </div>
          <button
            onClick={() => setPfModalOpen(false)}
            className="text-bs-muted hover:text-bs-text cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          <p className="text-sm text-bs-muted">{translate(language, 'pfSignInHint')}</p>
        ) : (
          <>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-bs-muted block mb-1.5">
                  {translate(language, 'activeServerSeed')}
                </label>
                <div className="bg-bs-bg border border-bs-line rounded-xl p-2.5 font-mono text-bs-text break-all">
                  {data?.active.server_seed_hash || '...'}
                </div>
              </div>

              <div>
                <label className="text-bs-muted block mb-1.5">
                  {translate(language, 'clientSeed')}
                </label>
                <div className="flex gap-2">
                  <input
                    value={clientSeed}
                    onChange={(e) => setClientSeed(e.target.value)}
                    className="ui-input flex-1 px-3 py-2 font-mono"
                  />
                  <button
                    onClick={handleSaveClientSeed}
                    className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white font-semibold cursor-pointer"
                  >
                    {translate(language, 'save')}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-bs-muted">
                  Nonce: <strong className="text-bs-text">{data?.active.nonce ?? 0}</strong>
                </span>
                <button
                  onClick={handleRotate}
                  className="ui-input flex items-center gap-1.5 px-3 py-1.5 text-bs-accent hover:border-bs-accent/40 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{translate(language, 'rotateSeed')}</span>
                </button>
              </div>
            </div>

            {msg && (
              <div className="text-xs bg-bs-accent/10 border border-bs-accent/30 text-bs-accent rounded-xl px-3 py-2">
                {msg}
              </div>
            )}

            {data && data.history.length > 0 && (
              <div className="pt-3 border-t border-bs-line">
                <div className="text-xs font-medium text-bs-muted mb-2">
                  {translate(language, 'revealedSeeds')}
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1.5 text-[11px] font-mono">
                  {data.history.map((h) => (
                    <div
                      key={h.server_seed_hash}
                      className="bg-bs-bg p-2.5 rounded-xl border border-bs-line text-bs-text"
                    >
                      <div className="truncate">Seed: {h.server_seed}</div>
                      <div className="text-bs-muted">
                        Client: {h.client_seed} · Nonce: {h.nonce}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
