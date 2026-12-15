import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Package, Search, ShieldCheck, Star, X, Zap } from 'lucide-react';
import { apiFetch, displayInputToUsd, formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { ItemCard } from '../../components/ItemCard';
import { SkinImage } from '../../components/SkinImage';
import { CardSkeletonGrid, EmptyState, PanelHeader } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { rarityColor, splitItemName } from '../../lib/items';
import { sfx } from '../../lib/sound';
import { useAppStore } from '../../stores/useAppStore';
import type { CaseDetail, CaseOpenResult, CaseSummary, CatalogItem } from '../../types';
import { CaseArt, hasFloatingArt } from './CaseArt';
import { CaseReelGrid, CaseRoller } from './CaseRoller';
import { StarDrop } from './StarDrop';
import { EmblemIcon } from './emblems';
import { GROUPS, groupBlurb, groupDef, groupName, groupRank } from './groups';
import { BADGE_STYLES, PRICE_RANGES, hexToRgba, normalizeSearch, t } from './utils';

const FAV_KEY = 'skydrop_fav_cases';
const SPIN_MS = 5200;
const STAR_PAUSE_MS = 500; // pause between the roulette stopping and the star remelting
const COUNTS = [1, 2, 3, 4, 5, 10];
const MAX_COUNT = 10;

type SortKey = 'price_asc' | 'price_desc' | 'value' | 'jackpot' | 'profit' | 'az';

interface Filters {
  search: string;
  category: string;
  sort: SortKey;
  priceFrom: string;
  priceTo: string;
  range: string;
  affordableOnly: boolean;
  favOnly: boolean;
  grouped: boolean;
}

const DEFAULT_FILTERS: Filters = {
  search: '',
  category: 'all',
  sort: 'price_asc',
  priceFrom: '',
  priceTo: '',
  range: 'all',
  affordableOnly: false,
  favOnly: false,
  grouped: true,
};

function useFavs() {
  const [favs, setFavs] = useState<string[]>(loadFavs);
  const toggleFav = (slug: string) => {
    const next = favs.includes(slug) ? favs.filter((s) => s !== slug) : [...favs, slug];
    setFavs(next);
    saveFavs(next);
  };
  return { favs, toggleFav };
}

function loadFavs(): string[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveFavs(favs: string[]) {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(favs));
  } catch {
    // storage unavailable — favorites just won't persist
  }
}

export function CasesPage() {
  const [slug, setSlug] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  useEffect(() => {
    document.querySelector('main')?.scrollTo({ top: 0 });
  }, [slug]);

  if (slug) return <CaseDetailView key={slug} slug={slug} onBack={() => setSlug(null)} onSwitch={setSlug} />;
  return <CaseList onOpen={setSlug} filters={filters} setFilters={setFilters} />;
}

/* ------------------------------------------------------------------ */
/*  List                                                               */
/* ------------------------------------------------------------------ */

function CaseList({
  onOpen,
  filters,
  setFilters,
}: {
  onOpen: (slug: string) => void;
  filters: Filters;
  setFilters: (f: Filters) => void;
}) {
  const { user, language, currency, rates, setPfModalOpen } = useAppStore();
  const rate = rates[currency] ?? 1;

  const { data, isLoading } = useQuery({
    queryKey: ['cases'],
    queryFn: () => apiFetch<{ packs: CaseSummary[] }>('/packs'),
    staleTime: 30_000,
  });

  const { favs, toggleFav } = useFavs();
  const { search, category, sort, priceFrom, priceTo, range, affordableOnly, favOnly, grouped } = filters;
  const patch = (p: Partial<Filters>) => setFilters({ ...filters, ...p });

  const cases = useMemo(() => data?.packs ?? [], [data]);

  // pre-normalised search text per case: what the case is called vs. which skins it can drop
  const index = useMemo(() => {
    const map = new Map<string, { main: string; skins: Array<{ label: string; norm: string }> }>();
    for (const c of cases) {
      map.set(c.slug, {
        main: normalizeSearch(`${c.title} ${c.category} ${groupName(language, c.category)} ${c.theme} ${c.badge ?? ''} ${c.top_item?.name ?? ''}`),
        skins: (c.skins ?? []).map((label) => ({ label, norm: normalizeSearch(label) })),
      });
    }
    return map;
  }, [cases, language]);

  const matched = useMemo(() => {
    const tokens = normalizeSearch(search).split(' ').filter(Boolean);
    const fromUsd = Number(displayInputToUsd(priceFrom, rate)) || 0;
    const toRaw = displayInputToUsd(priceTo, rate);
    const toUsd = toRaw ? Number(toRaw) : Number.POSITIVE_INFINITY;
    const bucket = PRICE_RANGES.find((r) => r.key === range);

    const out: Array<{ c: CaseSummary; hit: string | null }> = [];
    for (const c of cases) {
      if (c.price_coins < fromUsd || c.price_coins > toUsd) continue;
      if (bucket && (c.price_coins < bucket.from || c.price_coins >= bucket.to)) continue;
      if (affordableOnly && user && c.price_coins > user.balance) continue;
      if (favOnly && !favs.includes(c.slug)) continue;

      let hit: string | null = null;
      if (tokens.length) {
        const idx = index.get(c.slug);
        if (!idx) continue;
        const skinsBlob = idx.skins.map((s) => s.norm).join(' | ');
        const ok = tokens.every((tk) => idx.main.includes(tk) || skinsBlob.includes(tk));
        if (!ok) continue;
        // when the match comes from a skin (not the case name) show which skin it was
        if (!tokens.every((tk) => idx.main.includes(tk))) {
          hit = idx.skins.find((s) => tokens.some((tk) => s.norm.includes(tk)))?.label ?? null;
        }
      }
      out.push({ c, hit });
    }

    out.sort((x, y) => {
      const a = x.c;
      const b = y.c;
      switch (sort) {
        case 'price_desc':
          return b.price_coins - a.price_coins;
        case 'value':
          return b.rtp - a.rtp || b.profit_chance - a.profit_chance;
        case 'jackpot':
          return b.max_price - a.max_price;
        case 'profit':
          return b.profit_chance - a.profit_chance;
        case 'az':
          return a.title.localeCompare(b.title);
        default:
          return a.price_coins - b.price_coins;
      }
    });
    return out;
  }, [cases, search, priceFrom, priceTo, range, rate, affordableOnly, favOnly, favs, sort, user, index]);

  // how many matching cases each group has (the group chips show it), and the list for the chosen group
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const { c } of matched) m.set(c.category, (m.get(c.category) ?? 0) + 1);
    return m;
  }, [matched]);
  const filtered = useMemo(() => (category === 'all' ? matched : matched.filter(({ c }) => c.category === category)), [matched, category]);

  // groups in site order (known ones first), each with its cases already sorted by the chosen sort
  const sections = useMemo(() => {
    const by = new Map<string, Array<{ c: CaseSummary; hit: string | null }>>();
    for (const e of filtered) {
      const list = by.get(e.c.category);
      if (list) list.push(e);
      else by.set(e.c.category, [e]);
    }
    return [...by.entries()].sort((a, b) => groupRank(a[0]) - groupRank(b[0]) || a[0].localeCompare(b[0]));
  }, [filtered]);

  const resetFilters = () => setFilters(DEFAULT_FILTERS);
  const hasFilters = JSON.stringify({ ...filters, grouped: true }) !== JSON.stringify({ ...DEFAULT_FILTERS, grouped: true });
  const extraGroups = [...counts.keys()].filter((k) => !groupDef(k)).sort();

  const chip = (active: boolean) =>
    `shrink-0 px-3 py-1.5 rounded-xl border text-[12px] font-medium transition-colors cursor-pointer ${
      active
        ? 'border-bs-accent/50 bg-bs-accent/10 text-bs-accent-hi'
        : 'border-bs-line bg-bs-bg text-bs-muted hover:text-bs-text hover:border-bs-line-strong'
    }`;

  const groupChip = (active: boolean, color?: string) =>
    `shrink-0 px-3 py-1.5 rounded-xl border text-[12px] font-semibold transition-colors cursor-pointer ${
      active
        ? color
          ? 'text-white'
          : 'border-bs-accent/50 bg-bs-accent/10 text-bs-accent-hi'
        : 'border-bs-line bg-bs-card text-bs-muted hover:text-bs-text hover:border-bs-line-strong'
    }`;

  const renderCard = ({ c, hit }: { c: CaseSummary; hit: string | null }) => (
    <CaseCard
      key={c.slug}
      c={c}
      hit={hit}
      fav={favs.includes(c.slug)}
      onFav={() => toggleFav(c.slug)}
      onOpen={() => onOpen(c.slug)}
    />
  );

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1520px] mx-auto">
      <div className="ui-surface p-4 sm:p-5 space-y-3 sm:space-y-4">
        <PanelHeader
          title={translate(language, 'cases')}
          subtitle={
            <>
              {cases.length} {translate(language, 'casesSub')}
              {hasFilters && !isLoading && (
                <span className="text-bs-dim">
                  {' '}
                  · {filtered.length} {t(language, 'results')}
                </span>
              )}
            </>
          }
          right={
            <>
              {user && (
                <button onClick={() => patch({ affordableOnly: !affordableOnly })} className={chip(affordableOnly)}>
                  {translate(language, 'affordable')} ({formatCoins(user.balance)})
                </button>
              )}
              <button
                onClick={() => patch({ favOnly: !favOnly })}
                className={`${chip(favOnly)} flex items-center gap-1.5`}
              >
                <Star className="w-3.5 h-3.5" fill={favOnly ? 'currentColor' : 'none'} />
                <span>{translate(language, 'favorites')}</span>
              </button>
              <button
                onClick={() => setPfModalOpen(true)}
                className="max-sm:hidden px-3 py-1.5 rounded-xl border border-bs-line bg-bs-bg text-[12px] font-medium text-bs-muted hover:text-bs-text hover:border-bs-line-strong flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-bs-accent" />
                <span>{translate(language, 'fairness')}</span>
              </button>
            </>
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sort}
            onChange={(e) => patch({ sort: e.target.value as SortKey })}
            className="ui-input px-3 py-2"
          >
            <option value="price_asc">{translate(language, 'lowToHigh')}</option>
            <option value="price_desc">{translate(language, 'highToLow')}</option>
            <option value="value">{translate(language, 'sortBestValue')}</option>
            <option value="jackpot">{translate(language, 'sortJackpot')}</option>
            <option value="az">{t(language, 'sortAz')}</option>
          </select>

          <input
            type="number"
            min="0"
            placeholder={translate(language, 'from')}
            value={priceFrom}
            onChange={(e) => patch({ priceFrom: e.target.value, range: 'all' })}
            className="ui-input w-24 px-3 py-2 max-sm:hidden"
          />
          <input
            type="number"
            min="0"
            placeholder={translate(language, 'to')}
            value={priceTo}
            onChange={(e) => patch({ priceTo: e.target.value, range: 'all' })}
            className="ui-input w-24 px-3 py-2 max-sm:hidden"
          />

          <div className="relative flex-1 min-w-[180px] max-sm:order-first max-sm:basis-full">
            <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={translate(language, 'searchCases')}
              value={search}
              onChange={(e) => patch({ search: e.target.value })}
              className="ui-input w-full pl-9 pr-8 py-2"
            />
            {search && (
              <button
                onClick={() => patch({ search: '' })}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-bs-dim hover:text-bs-text cursor-pointer"
                aria-label="Clear"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* quick price buckets */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <span className="max-sm:hidden shrink-0 text-[10px] uppercase tracking-widest text-bs-dim pr-1">
            {t(language, 'quickRanges')}
          </span>
          <button onClick={() => patch({ range: 'all' })} className={chip(range === 'all')}>
            {t(language, 'priceAny')}
          </button>
          {PRICE_RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => patch({ range: range === r.key ? 'all' : r.key, priceFrom: '', priceTo: '' })}
              className={`${chip(range === r.key)} tabular-nums`}
            >
              {Number.isFinite(r.to) ? `${formatCoins(r.from)} – ${formatCoins(r.to)}` : `${formatCoins(r.from)}+`}
            </button>
          ))}
        </div>
      </div>

      {/* group navigation: pick a theme, or keep everything grouped */}
      <div className="sticky top-0 z-30 -mx-3 sm:-mx-6 lg:-mx-8 px-3 sm:px-6 lg:px-8 py-2 bg-bs-bg/90 backdrop-blur-md border-b border-bs-line/60">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button onClick={() => patch({ category: 'all' })} className={`${groupChip(category === 'all')} flex items-center gap-1.5`}>
            <Package className="w-3.5 h-3.5" />
            <span>{t(language, 'allGroups')}</span>
            <span className="tabular-nums opacity-70">{matched.length}</span>
          </button>
          {GROUPS.filter((g) => counts.has(g.key) || category === g.key).map((g) => (
            <button
              key={g.key}
              onClick={() => patch({ category: category === g.key ? 'all' : g.key })}
              className={`${groupChip(category === g.key, g.color)} flex items-center gap-1.5`}
              style={category === g.key ? { borderColor: hexToRgba(g.color, 0.6), background: hexToRgba(g.color, 0.14), color: '#fff' } : undefined}
            >
              <g.icon className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span>{groupName(language, g.key)}</span>
              <span className="tabular-nums opacity-70">{counts.get(g.key) ?? 0}</span>
            </button>
          ))}
          {extraGroups.map((k) => (
            <button key={k} onClick={() => patch({ category: category === k ? 'all' : k })} className={groupChip(category === k)}>
              {k} <span className="tabular-nums opacity-70">{counts.get(k) ?? 0}</span>
            </button>
          ))}
          {category === 'all' && (
            <div className="ml-auto shrink-0 pl-2 flex rounded-xl border border-bs-line bg-bs-bg p-0.5 text-[11px] font-medium">
              {[
                [true, t(language, 'byTheme')],
                [false, t(language, 'byPrice')],
              ].map(([val, label]) => (
                <button
                  key={String(val)}
                  onClick={() => patch({ grouped: val as boolean })}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    grouped === val ? 'bg-bs-raised text-bs-text' : 'text-bs-dim hover:text-bs-muted'
                  }`}
                >
                  {label as string}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="grid">
          <CardSkeletonGrid count={10} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="ui-surface">
          <EmptyState
            icon={<Package className="w-5 h-5" />}
            title={translate(language, 'noCases')}
            hint={translate(language, 'noCasesHint')}
            action={
              <button
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl border border-bs-line bg-bs-bg text-xs font-medium text-bs-text hover:border-bs-line-strong cursor-pointer"
              >
                {translate(language, 'resetFilters')}
              </button>
            }
          />
        </div>
      ) : category === 'all' && !grouped ? (
        <div className={CARD_GRID}>{filtered.map(renderCard)}</div>
      ) : (
        <div className="space-y-7 sm:space-y-9">
          {sections.map(([key, list]) => (
            <GroupSection
              key={key}
              category={key}
              entries={list.map((e) => e.c)}
              onShowOnly={category === 'all' ? () => patch({ category: key }) : undefined}
            >
              {list.map(renderCard)}
            </GroupSection>
          ))}
        </div>
      )}
    </div>
  );
}

const CARD_GRID = 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4';

/** One themed section of the list: a header (icon, name, what is inside, price range) and the grid of its cases. */
function GroupSection({
  category,
  entries,
  onShowOnly,
  children,
}: {
  category: string;
  entries: CaseSummary[];
  onShowOnly?: () => void;
  children: ReactNode;
}) {
  const { language } = useAppStore();
  useAppStore((s) => s.currency);
  const def = groupDef(category);
  const color = def?.color ?? '#3f7cea';
  const Icon = def?.icon ?? Package;
  const prices = entries.map((c) => c.price_coins);
  const from = Math.min(...prices);
  const to = Math.max(...prices);
  const blurb = groupBlurb(language, category);

  return (
    <section className="space-y-3">
      <div
        className="relative overflow-hidden rounded-2xl border px-3.5 py-3 sm:px-5 sm:py-4 flex items-center gap-3 sm:gap-4"
        style={{
          borderColor: hexToRgba(color, 0.3),
          background: `linear-gradient(100deg, ${hexToRgba(color, 0.18)}, ${hexToRgba(color, 0.05)} 55%, transparent)`,
        }}
      >
        <Icon className="absolute -right-3 -bottom-6 w-28 h-28 opacity-[0.06] pointer-events-none" strokeWidth={1.5} />
        <div
          className="relative w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 text-white"
          style={{
            background: `linear-gradient(135deg, ${hexToRgba(color, 0.55)}, ${hexToRgba(color, 0.18)})`,
            border: `1px solid ${hexToRgba(color, 0.55)}`,
            boxShadow: `0 8px 22px -10px ${color}`,
          }}
        >
          <Icon className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2.1} />
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[16px] sm:text-[19px] font-black tracking-tight text-bs-text truncate">{groupName(language, category)}</h2>
            <span className="text-[11px] font-semibold tabular-nums shrink-0" style={{ color }}>
              {entries.length} {t(language, 'casesWord')}
            </span>
          </div>
          {blurb && <div className="text-[12px] text-bs-muted truncate max-sm:hidden mt-0.5">{blurb}</div>}
        </div>
        <div className="relative text-right shrink-0">
          <div className="text-[9px] uppercase tracking-widest text-bs-dim">{t(language, 'quickRanges')}</div>
          <div className="text-[12px] sm:text-[13px] font-bold tabular-nums text-bs-text">
            {from === to ? formatCoins(from) : `${formatCoins(from)} – ${formatCoins(to)}`}
          </div>
        </div>
        {onShowOnly && (
          <button
            onClick={onShowOnly}
            aria-label={`${t(language, 'showOnly')}: ${groupName(language, category)}`}
            title={`${t(language, 'showOnly')}: ${groupName(language, category)}`}
            className="relative max-sm:hidden shrink-0 w-8 h-8 rounded-lg border border-white/10 bg-black/30 hover:bg-black/50 flex items-center justify-center text-bs-muted hover:text-bs-text transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className={CARD_GRID}>{children}</div>
    </section>
  );
}

function CaseCard({
  c,
  hit,
  fav,
  onFav,
  onOpen,
}: {
  c: CaseSummary;
  hit?: string | null;
  fav: boolean;
  onFav: () => void;
  onOpen: () => void;
}) {
  const { language } = useAppStore();
  useAppStore((s) => s.currency);
  const c2 = c.color2 || c.color;
  const floating = hasFloatingArt(c.slug);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{ '--case': c.color, ...(floating ? {} : { borderColor: hexToRgba(c.color, 0.35) }) } as CSSProperties}
      className={
        floating
          ? 'group relative cursor-pointer rounded-2xl focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--case)]'
          : 'group case-card case-shine relative overflow-hidden rounded-2xl border cursor-pointer bg-bs-card transition-all duration-200 hover:-translate-y-1 hover:border-[var(--case)] hover:shadow-[0_18px_36px_-16px_var(--case)] focus:outline-none focus-visible:border-[var(--case)]'
      }
    >
      {/* the themed picture fills the whole card */}
      <CaseArt slug={c.slug} color={c.color} color2={c2} theme={c.theme} preview={c.preview} />

      {c.badge && (
        <span
          className={`absolute left-2.5 top-2.5 z-30 px-2 py-0.5 rounded-md border text-[9px] font-bold tracking-wider ${
            BADGE_STYLES[c.badge] ?? 'bg-bs-raised text-bs-muted border-bs-line'
          }`}
        >
          {c.badge}
        </span>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onFav();
        }}
        aria-label="Favorite"
        className={`absolute right-2 top-2 z-30 w-7 h-7 rounded-lg bg-black/40 hover:bg-black/60 flex items-center justify-center transition-colors cursor-pointer ${
          fav ? 'text-amber-300' : 'text-bs-muted hover:text-bs-text'
        }`}
      >
        <Star className="w-3.5 h-3.5" fill={fav ? 'currentColor' : 'none'} />
      </button>

      {/* name centered, price under it */}
      <div className={floating ? 'relative z-20 px-2 pb-1 -mt-3' : 'absolute inset-x-0 bottom-0 z-20 px-3.5 pb-3 pt-8'}>
        {hit && (
          <div className="mb-1 text-[10px] text-bs-muted truncate">
            <span className="text-bs-dim">{t(language, 'containsSkin')}:</span> {hit}
          </div>
        )}
        <div className="flex flex-col items-center text-center gap-1.5">
          <div className="min-w-0 w-full">
            <div className="text-[9px] uppercase tracking-widest font-semibold truncate" style={{ color: c.color }}>
              {groupName(language, c.category)}
            </div>
            <div className="text-[15px] font-black text-bs-text truncate leading-tight">{c.title}</div>
          </div>
          <div className="flex items-center justify-center gap-2 leading-tight">
            <div
              className="px-2.5 py-1 rounded-lg border text-[13px] font-bold tabular-nums text-bs-text"
              style={{
                background: `linear-gradient(135deg, ${hexToRgba(c.color, 0.32)}, ${hexToRgba(c2, 0.2)})`,
                borderColor: hexToRgba(c.color, 0.45),
              }}
            >
              <span>{formatCoins(c.price_coins)}</span>
            </div>
            <div className="text-[9px] uppercase tracking-wider text-bs-dim">
              {translate(language, 'jackpot')} <span style={{ color: c.color }}>{formatCoins(c.max_price)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Detail + opening                                                   */
/* ------------------------------------------------------------------ */

type Phase = 'idle' | 'spinning' | 'star' | 'done';

function CaseDetailView({ slug, onBack, onSwitch }: { slug: string; onBack: () => void; onSwitch: (slug: string) => void }) {
  const queryClient = useQueryClient();
  const { user, language, soundEnabled, turboMode, toggleTurbo, updateBalance, setPfModalOpen, setActiveTab } = useAppStore();
  useAppStore((s) => s.currency);

  const { data: detail, isLoading } = useQuery({
    queryKey: ['case', slug],
    queryFn: () => apiFetch<CaseDetail>(`/packs/${slug}`),
  });

  const { data: listData } = useQuery({
    queryKey: ['cases'],
    queryFn: () => apiFetch<{ packs: CaseSummary[] }>('/packs'),
    staleTime: 30_000,
  });
  const { favs, toggleFav } = useFavs();

  const [count, setCount] = useState(1);
  const [isMax, setIsMax] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [results, setResults] = useState<CaseOpenResult[]>([]);
  const [cost, setCost] = useState(0);
  const [doneCount, setDoneCount] = useState(0);
  const [starIdx, setStarIdx] = useState(0);
  const [starFromSpin, setStarFromSpin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selling, setSelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const handleRollerDone = useCallback(() => setDoneCount((n) => n + 1), []);
  const spinRef = useRef<HTMLDivElement>(null);

  // bring the roulette to the middle of the screen when the spin starts
  useEffect(() => {
    if (phase !== 'spinning') return;
    const id = window.requestAnimationFrame(() => spinRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    return () => window.cancelAnimationFrame(id);
  }, [phase]);

  // Esc closes the centred drop window (same as "keep")
  useEffect(() => {
    if (phase !== 'done') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setResults([]);
        setPhase('idle');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const resultsTotal = results.reduce((sum, r) => sum + r.item.price_coins, 0);

  // "falling star": the roulette stops on the skin that really dropped, then the star upgrades it (~x2)
  const starResults = results.filter((r) => r.star);
  const hasStar = starResults.length > 0;
  const visualItem = (r: CaseOpenResult): CatalogItem => (r.star && r.base_item ? r.base_item : r.item);
  const afterSpin = () => {
    setStarIdx(0);
    setStarFromSpin(true);
    setPhase(hasStar ? 'star' : 'done');
  };
  // finish the spin once every roller has landed (short pause so the winning cells stay visible for a moment)
  useEffect(() => {
    if (phase === 'spinning' && results.length > 0 && doneCount >= results.length) {
      if (soundEnabled) {
        if (resultsTotal >= cost) sfx.win();
        else sfx.tick();
      }
      const timer = window.setTimeout(() => {
        setStarIdx(0);
        setStarFromSpin(true);
        setPhase(hasStar ? 'star' : 'done');
      }, hasStar ? STAR_PAUSE_MS : 950);
      return () => window.clearTimeout(timer);
    }
  }, [phase, doneCount, results.length, soundEnabled, resultsTotal, cost, hasStar]);

  // neighbours on the price ladder: prev / next arrows + the "similar cases" row
  // arrows walk through the cases of the same group (by price); "similar" prefers the same group too
  const allCases = useMemo(() => [...(listData?.packs ?? [])].sort((a, b) => a.price_coins - b.price_coins), [listData]);
  const myCategory = allCases.find((c) => c.slug === slug)?.category ?? detail?.category;
  const ladder = useMemo(
    () => (myCategory ? allCases.filter((c) => c.category === myCategory) : allCases),
    [allCases, myCategory]
  );
  const ladderIdx = ladder.findIndex((c) => c.slug === slug);
  const prevCase = ladderIdx > 0 ? ladder[ladderIdx - 1] : null;
  const nextCase = ladderIdx >= 0 && ladderIdx < ladder.length - 1 ? ladder[ladderIdx + 1] : null;
  const sameGroupCount = Math.min(5, ladder.length - 1);
  const similar = useMemo(() => {
    const me = allCases.find((c) => c.slug === slug);
    if (!me) return [];
    const dist = (c: CaseSummary) => Math.abs(Math.log(c.price_coins / me.price_coins));
    const near = (list: CaseSummary[]) => [...list].sort((a, b) => dist(a) - dist(b));
    const mine = near(ladder.filter((c) => c.slug !== slug)).slice(0, 5);
    const rest = mine.length < 5 ? near(allCases.filter((c) => c.slug !== slug && c.category !== me.category)).slice(0, 5 - mine.length) : [];
    return [...mine, ...rest].sort((a, b) => a.price_coins - b.price_coins);
  }, [allCases, ladder, slug]);

  // contents are listed from the most expensive skin down; drop chances are intentionally not shown
  const sortedContents = useMemo(
    () => [...(detail?.items ?? [])].sort((a, b) => b.item.price_coins - a.item.price_coins),
    [detail]
  );

  if (isLoading || !detail) {
    return (
      <div className="p-3 sm:p-6 lg:p-8 max-w-[1520px] mx-auto">
        <CardSkeletonGrid count={6} />
      </div>
    );
  }

  const maxAffordable = user ? Math.max(1, Math.min(MAX_COUNT, Math.floor((user.balance + 1e-9) / detail.price_coins))) : MAX_COUNT;
  const effCount = isMax ? maxAffordable : count;
  const totalPrice = Math.round(detail.price_coins * effCount * 100) / 100;
  const locked = busy || phase === 'spinning';
  const canAfford = !!user && user.balance >= totalPrice;

  const openCase = async () => {
    if (!user || locked) return;
    setError(null);
    setToast(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ new_balance: number; cost: number; results: CaseOpenResult[] }>(
        `/packs/${detail.slug}/open`,
        { method: 'POST', body: JSON.stringify({ count: effCount }) }
      );
      updateBalance(res.new_balance);
      setResults(res.results);
      setCost(res.cost);
      setDoneCount(0);
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      if (turboMode) {
        setStarIdx(0);
        setStarFromSpin(false);
        setPhase(res.results.some((r) => r.star) ? 'star' : 'done');
        if (soundEnabled) {
          const total = res.results.reduce((s, r) => s + r.item.price_coins, 0);
          if (total >= res.cost) sfx.win();
          else sfx.tick();
        }
      } else {
        setPhase('spinning');
        if (soundEnabled) sfx.charge(SPIN_MS / 1000);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const sellItems = async (targets: CaseOpenResult[]) => {
    if (selling || targets.length === 0) return;
    setSelling(true);
    setError(null);
    let sold = 0;
    let lastBalance: number | null = null;
    const soldIds = new Set<number>();
    try {
      for (const r of targets) {
        const res = await apiFetch<{ sold_price: number; balance: number }>(
          `/inventory/${r.inventory_id}/sell`,
          { method: 'POST' }
        );
        sold += res.sold_price;
        lastBalance = res.balance;
        soldIds.add(r.inventory_id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      if (lastBalance !== null) updateBalance(lastBalance);
      setResults((prev) => prev.filter((r) => !soldIds.has(r.inventory_id)));
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      if (sold > 0) setToast(`${translate(language, 'soldFor')} ${formatCoins(sold)}`);
      setSelling(false);
    }
  };

  const keepItems = () => {
    setResults([]);
    setPhase('idle');
  };

  const openAgain = () => {
    setResults([]);
    setPhase('idle');
    void openCase();
  };

  const delta = resultsTotal - cost;

  const pill = (label: string, value: string, tone?: string) => (
    <div className="px-2.5 sm:px-3 py-2 rounded-xl bg-bs-bg/60 border border-bs-line sm:min-w-[92px] max-sm:flex-1">
      <div className="text-[10px] uppercase tracking-wider text-bs-dim">{label}</div>
      <div className={`text-[14px] font-bold tabular-nums ${tone ?? 'text-bs-text'}`}>{value}</div>
    </div>
  );

  const openLabel = !user
    ? translate(language, 'signInToOpen')
    : !canAfford
      ? translate(language, 'notEnough')
      : busy || phase === 'spinning'
        ? translate(language, 'opening')
        : `${translate(language, 'openCase')} · ${formatCoins(totalPrice)}`;

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1520px] mx-auto">
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 h-9 pr-2 text-[13px] sm:text-[12px] font-medium text-bs-muted hover:text-bs-text cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{translate(language, 'backToCases')}</span>
        </button>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => prevCase && onSwitch(prevCase.slug)}
            disabled={!prevCase || locked}
            title={prevCase ? `${t(language, 'prevCase')}: ${prevCase.title}` : t(language, 'prevCase')}
            className="h-8 w-8 rounded-lg border border-bs-line bg-bs-bg text-bs-muted hover:text-bs-text hover:border-bs-line-strong flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => nextCase && onSwitch(nextCase.slug)}
            disabled={!nextCase || locked}
            title={nextCase ? `${t(language, 'nextCase')}: ${nextCase.title}` : t(language, 'nextCase')}
            className="h-8 w-8 rounded-lg border border-bs-line bg-bs-bg text-bs-muted hover:text-bs-text hover:border-bs-line-strong flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className="group relative overflow-hidden rounded-2xl border border-bs-line p-4 sm:p-6"
        style={{
          background: `radial-gradient(90% 130% at 0% 0%, ${hexToRgba(detail.color, 0.3)}, transparent 62%), radial-gradient(70% 110% at 100% 100%, ${hexToRgba(detail.color2 || detail.color, 0.22)}, transparent 70%), var(--color-bs-card)`,
          borderColor: hexToRgba(detail.color, 0.3),
        }}
      >
        <EmblemIcon
          theme={detail.theme}
          color={detail.color}
          className="absolute -right-10 -top-10 w-72 h-72 opacity-[0.06] rotate-12 pointer-events-none"
        />
        <div className="relative flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-4 sm:gap-6">
          <div className="w-40 sm:w-64 shrink-0 mx-auto sm:mx-0">
            <CaseArt
              slug={detail.slug}
              color={detail.color}
              color2={detail.color2}
              theme={detail.theme}
              preview={detail.preview}
              className="rounded-2xl border border-white/10"
            />
          </div>

          <div className="flex-1 w-full sm:w-auto sm:min-w-[260px] space-y-3 sm:space-y-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: detail.color }}>
                  {groupName(language, detail.category)}
                </span>
                {detail.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[9px] font-bold tracking-wider ${
                      BADGE_STYLES[detail.badge] ?? 'bg-bs-raised text-bs-muted border-bs-line'
                    }`}
                  >
                    {detail.badge}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-bs-text mt-1">{detail.title}</h1>
            </div>

            <div className="flex flex-wrap gap-2">
              {pill('RTP', `${detail.rtp.toFixed(1)}%`, 'text-emerald-400')}
              {pill(translate(language, 'jackpot'), formatCoins(detail.max_price))}
              {pill(translate(language, 'caseItems'), String(detail.items_count))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex bg-bs-bg border border-bs-line rounded-xl p-1 max-sm:w-full max-sm:order-1">
                {COUNTS.map((n) => (
                  <button
                    key={n}
                    disabled={locked}
                    onClick={() => {
                      setIsMax(false);
                      setCount(n);
                    }}
                    className={`max-sm:flex-1 px-3 max-sm:px-1 py-1.5 max-sm:py-2.5 rounded-lg text-[12px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      !isMax && count === n ? 'bg-bs-accent text-white' : 'text-bs-muted hover:text-bs-text'
                    }`}
                  >
                    x{n}
                  </button>
                ))}
                <button
                  disabled={locked}
                  onClick={() => setIsMax(true)}
                  title={t(language, 'maxHint')}
                  className={`max-sm:flex-1 px-3 max-sm:px-1 py-1.5 max-sm:py-2.5 rounded-lg text-[12px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    isMax ? 'bg-bs-accent text-white' : 'text-bs-muted hover:text-bs-text'
                  }`}
                >
                  {isMax ? `${t(language, 'max')} x${effCount}` : t(language, 'max')}
                </button>
              </div>

              <button
                onClick={toggleTurbo}
                title={translate(language, 'fast')}
                className={`max-sm:order-3 h-[38px] max-sm:h-11 px-3 rounded-xl border text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  turboMode
                    ? 'border-bs-accent/50 bg-bs-accent/10 text-bs-accent-hi'
                    : 'border-bs-line bg-bs-bg text-bs-muted hover:text-bs-text'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{translate(language, 'fast')}</span>
              </button>

              <button
                onClick={openCase}
                disabled={!user || !canAfford || locked}
                className="max-sm:order-2 max-sm:w-full h-[38px] max-sm:h-14 px-6 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim disabled:shadow-none text-white text-[13px] max-sm:text-base font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {openLabel}
              </button>

              <button
                onClick={() => setPfModalOpen(true)}
                className="max-sm:hidden text-[11px] text-bs-dim hover:text-bs-text flex items-center gap-1 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{translate(language, 'fairness')}</span>
              </button>
            </div>

            {error && (
              <div className="px-3 py-2 rounded-xl border border-bs-fail/40 bg-bs-fail/10 text-xs font-medium text-bs-fail">
                {error}
              </div>
            )}
          </div>
        </div>
      </div>

      {phase === 'spinning' && results.length > 0 && (
        <div ref={spinRef} className="space-y-2.5 animate-fade-up">
          {results.length <= 3 ? (
            results.map((r, i) => (
              <CaseRoller
                key={r.inventory_id}
                pool={detail.items}
                winner={visualItem(r)}
                star={!!r.star}
                durationMs={SPIN_MS + i * 320}
                compact={results.length > 1}
                color={detail.color}
                onDone={handleRollerDone}
              />
            ))
          ) : (
            <CaseReelGrid
              pool={detail.items}
              winners={results.map((r) => ({ key: r.inventory_id, item: visualItem(r), star: !!r.star }))}
              baseMs={SPIN_MS}
              color={detail.color}
              onDone={handleRollerDone}
            />
          )}
          <div className="flex justify-end">
            <button
              onClick={afterSpin}
              className="ui-input px-3 py-1.5 text-xs cursor-pointer hover:border-bs-line-strong"
            >
              {translate(language, 'skip')}
            </button>
          </div>
        </div>
      )}

      {phase === 'star' && starResults[starIdx] && (
        <StarDrop
          key={starResults[starIdx].inventory_id}
          item={starResults[starIdx].item}
          counter={starResults.length > 1 ? `${starIdx + 1} / ${starResults.length}` : undefined}
          from={starResults[starIdx].base_item ?? starResults[starIdx].item}
          fast={!starFromSpin || starIdx > 0}
          onClose={() => (starIdx + 1 < starResults.length ? setStarIdx(starIdx + 1) : setPhase('done'))}
        />
      )}

      {toast && (
        <div className="px-4 py-2.5 rounded-xl border border-bs-accent/30 bg-bs-accent/10 text-xs font-medium text-bs-accent animate-fade-up">
          {toast}
        </div>
      )}

      {phase === 'done' && results.length > 0 && (() => {
        const best = results.reduce((a, b) => (b.item.price_coins > a.item.price_coins ? b : a), results[0]);
        const glow = rarityColor(best.item);
        const single = results.length === 1;
        const one = results[0].item;
        const oneName = splitItemName(one.name);
        const btn =
          'h-9 px-4 rounded-xl border border-bs-line bg-bs-bg hover:border-bs-line-strong text-[12px] font-medium text-bs-text transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
        return (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 animate-fade-up"
            onClick={() => !selling && keepItems()}
            role="dialog"
            aria-modal="true"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[980px] max-h-[92dvh] overflow-y-auto rounded-3xl border p-4 sm:p-7 text-center"
              style={{
                borderColor: hexToRgba(glow, 0.45),
                background: `radial-gradient(70% 60% at 50% 30%, ${hexToRgba(glow, 0.26)}, transparent 70%), var(--color-bs-card)`,
                boxShadow: `0 0 80px -20px ${hexToRgba(glow, 0.6)}`,
              }}
            >
              <button
                onClick={keepItems}
                disabled={selling}
                aria-label="Close"
                className="absolute right-3 top-3 h-8 w-8 rounded-lg border border-bs-line bg-bs-bg text-bs-muted hover:text-bs-text flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="text-[13px] uppercase tracking-[0.2em] font-semibold" style={{ color: glow }}>
                {translate(language, 'youWon')}
              </div>

              {single ? (
                <div className="animate-case-win mt-3 flex flex-col items-center">
                  <div className="relative w-full max-w-[420px]">
                    <div
                      className="absolute inset-x-[10%] top-[18%] h-[60%] rounded-full opacity-50"
                      style={{ background: `radial-gradient(closest-side, ${glow}, transparent)` }}
                    />
                    <SkinImage
                      src={one.image_url}
                      alt={one.name}
                      className="relative w-full h-52 sm:h-64 drop-shadow-[0_18px_22px_rgba(0,0,0,0.65)]"
                    />
                  </div>
                  <div className="mt-1 text-[12px] text-bs-muted">{oneName.weapon || one.category}</div>
                  <div className="text-2xl sm:text-3xl font-black tracking-tight text-bs-text">{oneName.skin}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-xl font-bold tabular-nums text-bs-text">
                    <Coin className="w-4 h-4" />
                    {formatCoins(one.price_coins)}
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  {results.map((r) => (
                    <div key={r.inventory_id} className="animate-case-win w-[calc(50%-0.375rem)] sm:w-[188px] text-left">
                      <ItemCard
                        item={r.item}
                        action={{
                          label: translate(language, 'sell'),
                          variant: 'primary',
                          disabled: selling,
                          onClick: () => sellItems([r]),
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 text-[12px] text-bs-muted flex items-center justify-center gap-2">
                <span>
                  {translate(language, 'totalValue')}:{' '}
                  <span className="font-semibold text-bs-text">{formatCoins(resultsTotal)}</span>
                </span>
                <span className={`font-semibold ${delta >= 0 ? 'text-emerald-400' : 'text-bs-fail'}`}>
                  {delta >= 0 ? '+' : '−'}
                  {formatCoins(Math.abs(delta))}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() => sellItems(results)}
                  disabled={selling}
                  className="max-sm:w-full max-sm:h-12 h-9 px-5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-[12px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {translate(language, 'sellAll')} · {formatCoins(resultsTotal)}
                </button>
                <button onClick={keepItems} disabled={selling} className={`${btn} max-sm:flex-1 max-sm:h-11`}>
                  {translate(language, 'keepItems')}
                </button>
                <button onClick={() => setActiveTab('upgrade')} disabled={selling} className={`${btn} max-sm:hidden`}>
                  {t(language, 'goUpgrade')}
                </button>
                <button onClick={() => setActiveTab('inventory')} disabled={selling} className={`${btn} max-sm:hidden`}>
                  {t(language, 'goInventory')}
                </button>
                <button onClick={openAgain} disabled={selling || !canAfford || locked} className={`${btn} max-sm:flex-1 max-sm:h-11`}>
                  {translate(language, 'openAgain')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <div className="ui-surface p-4 sm:p-5 space-y-4">
        <PanelHeader
          title={translate(language, 'caseContents')}
          subtitle={`${detail.items_count} ${translate(language, 'caseItems').toLowerCase()}`}
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
          {sortedContents.map(({ item }) => (
            <DropCard key={item.id} item={item} />
          ))}
        </div>
      </div>

      {similar.length > 0 && (
        <div className="max-sm:hidden space-y-3">
          <h2 className="text-[15px] font-semibold text-bs-text tracking-tight">
            {sameGroupCount >= 5 && myCategory ? `${t(language, 'moreIn')}: ${groupName(language, myCategory)}` : t(language, 'similar')}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {similar.map((c) => (
              <CaseCard
                key={c.slug}
                c={c}
                fav={favs.includes(c.slug)}
                onFav={() => toggleFav(c.slug)}
                onOpen={() => onSwitch(c.slug)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function DropCard({ item }: { item: CatalogItem }) {
  useAppStore((s) => s.currency);
  const { weapon, skin } = splitItemName(item.name);
  const color = rarityColor(item);
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-bs-line bg-bs-card p-3 flex flex-col gap-1 transition-all duration-200 hover:-translate-y-0.5 hover:border-bs-line-strong">
      <div className="flex items-center justify-end gap-2 text-[11px]">
        <span className="font-semibold text-bs-text tabular-nums truncate">{formatCoins(item.price_coins)}</span>
      </div>
      <div className="relative flex items-center justify-center">
        <div
          className="absolute w-16 h-8 rounded-full blur-2xl opacity-15 group-hover:opacity-30 transition-opacity"
          style={{ background: color }}
        />
        <SkinImage
          src={item.image_url}
          alt={item.name}
          className="relative w-full h-[78px] transition-transform duration-300 group-hover:scale-[1.07] drop-shadow-[0_10px_16px_rgba(0,0,0,0.5)]"
        />
      </div>
      <div className="min-w-0 pb-1">
        <div className="text-[10px] text-bs-muted truncate leading-tight">{weapon || item.category || item.item_type}</div>
        <div className="text-[12px] font-semibold text-bs-text truncate leading-tight">{skin}</div>
      </div>
      <div className="absolute left-4 right-4 bottom-0 h-[2px] rounded-full opacity-70" style={{ background: color }} />
    </div>
  );
}
