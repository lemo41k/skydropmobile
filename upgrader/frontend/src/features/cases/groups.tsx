import { Bomb, Crosshair, Crown, Flame, Gem, Hand, KeyRound, Palette, Sparkles, Swords, Target, Telescope } from 'lucide-react';
import type { ComponentType } from 'react';
import type { Language } from '../../lib/i18n';

/**
 * The case groups shown on the cases page. The key is the English `category` the backend stores for every case
 * (backend/app/db/cases_catalog.py, `GROUPS`); this file only adds how a group looks and what it is called.
 * Unknown categories still work: they are listed after the known groups under their raw name.
 */
export interface GroupDef {
  key: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  color: string;
  names: Partial<Record<Language, string>> & { en: string };
  blurbs: Partial<Record<Language, string>> & { en: string };
}

export const GROUPS: GroupDef[] = [
  {
    key: 'Starter',
    icon: Sparkles,
    color: '#5eead4',
    names: { en: 'Starter', ru: 'Стартовые', uk: 'Стартові', pl: 'Startowe', de: 'Einsteiger', fr: 'Débutant', es: 'Iniciales' },
    blurbs: {
      en: 'Cheap everyday cases: mixed skins, big jackpots',
      ru: 'Дешёвые кейсы на каждый день: разные скины и крупные джекпоты',
      uk: 'Дешеві кейси на кожен день: різні скіни та великі джекпоти',
      pl: 'Tanie skrzynie na co dzień: mieszane skiny, duże jackpoty',
    },
  },
  {
    key: 'Pistols',
    icon: Crosshair,
    color: '#fb923c',
    names: { en: 'Pistols', ru: 'Пистолеты', uk: 'Пістолети', pl: 'Pistolety', de: 'Pistolen', fr: 'Pistolets', es: 'Pistolas' },
    blurbs: {
      en: 'Only Glock, only USP-S, only Deagle and other sidearms',
      ru: 'Только Glock, только USP-S, только Deagle и другие пистолеты',
      uk: 'Лише Glock, лише USP-S, лише Deagle та інші пістолети',
      pl: 'Tylko Glock, tylko USP-S, tylko Deagle i inne pistolety',
    },
  },
  {
    key: 'Rifles',
    icon: Target,
    color: '#f87171',
    names: { en: 'Rifles', ru: 'Винтовки', uk: 'Гвинтівки', pl: 'Karabiny', de: 'Gewehre', fr: 'Fusils', es: 'Rifles' },
    blurbs: {
      en: 'AK-47, M4 and assault rifle cases',
      ru: 'Кейсы с AK-47, M4 и штурмовыми винтовками',
      uk: 'Кейси з AK-47, M4 та штурмовими гвинтівками',
      pl: 'Skrzynie z AK-47, M4 i karabinami szturmowymi',
    },
  },
  {
    key: 'Snipers',
    icon: Telescope,
    color: '#4ade80',
    names: { en: 'Snipers', ru: 'Снайперки', uk: 'Снайперки', pl: 'Snajperki', de: 'Scharfschützen', fr: 'Snipers', es: 'Francotiradores' },
    blurbs: {
      en: 'AWP and scout: one shot, one jackpot',
      ru: 'AWP и скаут: один выстрел, один джекпот',
      uk: 'AWP та скаут: один постріл, один джекпот',
      pl: 'AWP i scout: jeden strzał, jeden jackpot',
    },
  },
  {
    key: 'SMGs & Heavy',
    icon: Bomb,
    color: '#facc15',
    names: {
      en: 'SMGs & Heavy',
      ru: 'ПП и тяжёлое',
      uk: 'ПП та важке',
      pl: 'SMG i ciężka',
      de: 'MPs & Schwere',
      fr: 'SMG & lourdes',
      es: 'Subfusiles y pesadas',
    },
    blurbs: {
      en: 'Submachine guns, shotguns and machine guns',
      ru: 'Пистолеты-пулемёты, дробовики и пулемёты',
      uk: 'Пістолети-кулемети, дробовики та кулемети',
      pl: 'Pistolety maszynowe, strzelby i karabiny maszynowe',
    },
  },
  {
    key: 'Knives',
    icon: Swords,
    color: '#a78bfa',
    names: { en: 'Knives', ru: 'Ножи', uk: 'Ножі', pl: 'Noże', de: 'Messer', fr: 'Couteaux', es: 'Cuchillos' },
    blurbs: {
      en: 'Knife cases: single models and finishes',
      ru: 'Кейсы с ножами: отдельные модели и расцветки',
      uk: 'Кейси з ножами: окремі моделі та розфарбування',
      pl: 'Skrzynie z nożami: pojedyncze modele i wykończenia',
    },
  },
  {
    key: 'Gloves',
    icon: Hand,
    color: '#38bdf8',
    names: { en: 'Gloves', ru: 'Перчатки', uk: 'Рукавиці', pl: 'Rękawice', de: 'Handschuhe', fr: 'Gants', es: 'Guantes' },
    blurbs: {
      en: 'Gloves only, one model per case',
      ru: 'Только перчатки, по одной модели в кейсе',
      uk: 'Лише рукавиці, по одній моделі в кейсі',
      pl: 'Tylko rękawice, jeden model w skrzyni',
    },
  },
  {
    key: 'Colors',
    icon: Palette,
    color: '#f472b6',
    names: { en: 'Colors', ru: 'Цвета', uk: 'Кольори', pl: 'Kolory', de: 'Farben', fr: 'Couleurs', es: 'Colores' },
    blurbs: {
      en: 'Pick a colour: red, blue, green, pink, black and more',
      ru: 'Выбери цвет: красные, синие, зелёные, розовые, чёрные и другие',
      uk: 'Обери колір: червоні, сині, зелені, рожеві, чорні та інші',
      pl: 'Wybierz kolor: czerwone, niebieskie, zielone, różowe, czarne i inne',
    },
  },
  {
    key: 'Charms & Agents',
    icon: KeyRound,
    color: '#fcd34d',
    names: {
      en: 'Charms & Agents',
      ru: 'Брелки и агенты',
      uk: 'Брелоки та агенти',
      pl: 'Breloki i agenci',
      de: 'Anhänger & Agenten',
      fr: 'Porte-clés & agents',
      es: 'Llaveros y agentes',
    },
    blurbs: {
      en: 'Weapon charms (keychains) and agents instead of skins',
      ru: 'Брелки для оружия и агенты вместо скинов',
      uk: 'Брелоки для зброї та агенти замість скінів',
      pl: 'Breloki do broni i agenci zamiast skinów',
    },
  },
  {
    key: 'Themes',
    icon: Flame,
    color: '#818cf8',
    names: { en: 'Themes', ru: 'Тематические', uk: 'Тематичні', pl: 'Tematyczne', de: 'Themen', fr: 'Thèmes', es: 'Temáticos' },
    blurbs: {
      en: 'Story cases: dragons, ocean, neon, samurai, skulls and more',
      ru: 'Сюжетные кейсы: драконы, океан, неон, самураи, черепа и другие',
      uk: 'Сюжетні кейси: дракони, океан, неон, самураї, черепи та інші',
      pl: 'Skrzynie fabularne: smoki, ocean, neon, samuraje, czaszki i inne',
    },
  },
  {
    key: 'Covert',
    icon: Gem,
    color: '#ef4444',
    names: { en: 'Covert', ru: 'Тайное (красные)', uk: 'Таємне (червоні)', pl: 'Tajne (czerwone)', de: 'Verdeckt (rot)', fr: 'Secret (rouge)', es: 'Encubierto (rojo)' },
    blurbs: {
      en: 'Mixed red-tier skins: every drop is rare',
      ru: 'Смесь красных скинов: каждый дроп редкий',
      uk: 'Суміш червоних скінів: кожен дроп рідкісний',
      pl: 'Mieszanka czerwonych skinów: każdy drop jest rzadki',
    },
  },
  {
    key: 'High Rollers',
    icon: Crown,
    color: '#eab308',
    names: {
      en: 'High Rollers',
      ru: 'Для хайроллеров',
      uk: 'Для хайролерів',
      pl: 'Dla high rollerów',
      de: 'High Roller',
      fr: 'High Rollers',
      es: 'Grandes apostadores',
    },
    blurbs: {
      en: 'The most expensive cases with the biggest jackpots',
      ru: 'Самые дорогие кейсы с самыми большими джекпотами',
      uk: 'Найдорожчі кейси з найбільшими джекпотами',
      pl: 'Najdroższe skrzynie z największymi jackpotami',
    },
  },
];

const BY_KEY = new Map(GROUPS.map((g, i) => [g.key, { g, i }]));

export function groupDef(category: string): GroupDef | undefined {
  return BY_KEY.get(category)?.g;
}

/** Position of a group in the list (unknown categories go last). */
export function groupRank(category: string): number {
  return BY_KEY.get(category)?.i ?? GROUPS.length;
}

export function groupName(lang: Language, category: string): string {
  const g = BY_KEY.get(category)?.g;
  return g ? (g.names[lang] ?? g.names.en) : category;
}

export function groupBlurb(lang: Language, category: string): string {
  const g = BY_KEY.get(category)?.g;
  return g ? (g.blurbs[lang] ?? g.blurbs.en) : '';
}
