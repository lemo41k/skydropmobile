import { ChevronDown, FileText, HelpCircle, LifeBuoy, Mail, MessageCircle, X } from 'lucide-react';
import { translate } from '../lib/i18n';
import { useAppStore } from '../stores/useAppStore';

export type InfoModalTab = 'faq' | 'support' | 'terms' | null;

interface InfoModalProps {
  tab: InfoModalTab;
  onClose: () => void;
}

type Lang = 'ru' | 'en';
interface FaqItem {
  q: Record<Lang, string>;
  a: Record<Lang, string>;
}

const FAQ: FaqItem[] = [
  {
    q: { ru: 'Что такое монеты и скины?', en: 'What are coins and skins?' },
    a: {
      ru: 'Баланс на сайте — это внутренние монеты (отображаются в выбранной вами валюте). Скины в инвентаре — виртуальные предметы сайта. Любой скин можно мгновенно продать по цене каталога за монеты, а монеты потратить на кейсы, апгрейды, батлы и покупку скинов на Маркете.',
      en: 'Your balance is made of internal coins (shown in the currency you picked). Skins in your inventory are virtual items of the site. Any skin can be sold instantly at its catalog price for coins, and coins can be spent on cases, upgrades, battles and skins in the Market.',
    },
  },
  {
    q: { ru: 'Как открывать кейсы?', en: 'How do I open cases?' },
    a: {
      ru: 'Выберите кейс — внутри видно все скины и их шансы. Можно открыть сразу от 1 до 10 кейсов: для 1–3 кейсов крутятся горизонтальные ленты, для 4–10 — вертикальные. Кнопка «Турбо» ускоряет открытие, «Пропустить» сразу показывает результат. Результат определяется сервером заранее, анимация его только показывает.',
      en: 'Pick a case — every skin and its chance is visible inside. You can open 1 to 10 cases at once: horizontal reels for 1–3 cases, vertical reels for 4–10. “Turbo” speeds the opening up, “Skip” shows the result right away. The result is decided by the server beforehand; the animation only reveals it.',
    },
  },
  {
    q: { ru: 'Что такое падающая звезда ×2?', en: 'What is the falling star ×2?' },
    a: {
      ru: 'Иногда выпавший скин улучшается звездой: он превращается в скин, который примерно в 2 раза дороже выпавшего. Такой скин ещё во время прокрутки идёт в ленте в золотой рамке со значком «★ ×2». Когда лента остановится, скин трясётся, из него идут лучи, вспышка — и он меняется на улучшенный; вы получаете именно улучшенный скин. Звезда работает и в кейсах, и в батлах кейсами. Шанс звезды и выбор нового скина считаются честно (Provably Fair) отдельными бросками.',
      en: 'Sometimes the skin you pulled is upgraded by the star: it turns into a skin worth about 2× the one that dropped. While the reel is spinning, such a skin sits in a golden frame with a “★ ×2” mark. When the reel stops the skin trembles, rays burst out, there is a flash — and it becomes the upgraded skin; you receive the upgraded skin. The star works in cases and in case battles. Its chance and the new skin are rolled separately and are provably fair.',
    },
  },
  {
    q: { ru: 'Как работает Upgrade?', en: 'How does Upgrade work?' },
    a: {
      ru: 'Выберите один или несколько скинов (или добавьте баланс), выберите целевой скин справа и нажмите Upgrade. Шанс победы рассчитывается автоматически от стоимости ставки и цели (до 80%). При победе вы получаете целевой скин, при проигрыше ставка сгорает.',
      en: 'Select one or more skins from your inventory (or add balance), pick a target skin on the right and click Upgrade. Your win chance is calculated automatically from the stake and the target (up to 80%). If you win you get the target skin; if you lose the stake is gone.',
    },
  },
  {
    q: { ru: 'Дуэли на скины (VS Battles)', en: 'Skin duels (VS Battles)' },
    a: {
      ru: 'Создайте комнату на 2–4 игрока или присоединитесь к существующей. Каждый участник вносит скины, все одновременно крутят колесо 50% — игрок с наименьшим роллом забирает весь банк. В лобби могут присутствовать боты.',
      en: 'Create or join a 2–4 player room. Every participant puts in skins, everyone spins a 50% wheel at the same time — the lowest roll takes the whole pot. Bots may be present in the lobby.',
    },
  },
  {
    q: { ru: 'Батлы кейсами: как это устроено?', en: 'Case battles: how do they work?' },
    a: {
      ru: 'Выберите количество игроков (2–4), формат и режим, затем список кейсов (до 8 раундов). Каждый игрок платит полную стоимость всех кейсов и одновременно открывает одни и те же кейсы раунд за раундом. Победитель по правилам режима забирает все выпавшие скины. Батл стартует, когда заняты все места и все нажали «Готов»; можно добавить ботов. Создатель может удалить ожидающий батл — все получат взнос обратно. Ничья решается рулеткой между равными. Номер каждого батла виден в комнате и в «Истории» (кнопка рядом с переключателем на странице Батлов) — назовите его поддержке, если что-то пошло не так.',
      en: 'Pick the number of players (2–4), a format and a mode, then a list of cases (up to 8 rounds). Every player pays the full price of all cases and opens the same cases round by round at the same time. The winner, by the mode’s rules, takes every skin that dropped. The battle starts when all seats are taken and everyone pressed Ready; you can add bots. The creator can delete a waiting battle — everyone gets the entry fee back. A tie is decided by a roulette between the tied players. Each battle’s number is shown in the room and in “History” (the button next to the switch on the Battles page) — give it to support if something goes wrong.',
    },
  },
  {
    q: { ru: 'Форматы 1 на 1 и 2 на 2', en: 'Formats: 1 vs 1 and 2 vs 2' },
    a: {
      ru: '«1 на 1» — каждый сам за себя (2–4 игрока). «2 на 2» — две команды по двое (ровно 4 игрока): считается общий результат команды, побеждает команда, и призы делятся поровну между её игроками. Все режимы доступны в обоих форматах.',
      en: '“1 vs 1” — every player for themselves (2–4 players). “2 vs 2” — two teams of two (exactly 4 players): the team’s combined result counts, the winning team splits all prizes between its players. Every mode is available in both formats.',
    },
  },
  {
    q: { ru: 'Режимы батлов кейсами', en: 'Case battle modes' },
    a: {
      ru: 'Классика — побеждает наибольшая сумма дропа. Андердог — наименьшая сумма. Финальный дроп — побеждает самый дорогой скин последнего кейса. Дешёвый финиш — самый дешёвый скин последнего кейса. Большой куш — побеждает владелец самого дорогого скина за весь батл. Джекпот — случайный победитель, шанс равен вашей доле в общей сумме дропа. В режиме 2 на 2 те же правила применяются к команде: суммы игроков складываются, в «Большом куше» считается лучший дроп в команде, в «Джекпоте» шанс команды равен доле её суммы.',
      en: 'Classic — the highest total wins. Underdog — the lowest total wins. Final drop — the most expensive skin of the last case wins. Cheap finish — the cheapest skin of the last case wins. Big hit — whoever pulled the single most expensive skin of the whole battle wins. Jackpot — a random winner, your chance equals your share of the total value pulled. In 2 vs 2 the same rules apply to the team: the teammates’ results are added up, in Big hit the best drop in the team counts, in Jackpot the team’s chance is its share of the total.',
    },
  },
  {
    q: { ru: 'Инвентарь и Маркет', en: 'Inventory and Market' },
    a: {
      ru: 'В инвентаре хранятся выпавшие и купленные скины: их можно продать по цене каталога (по одному или сразу несколько) либо использовать в Upgrade и дуэлях. На Маркете можно купить скин из каталога за монеты. Цены каталога обновляются автоматически и могут меняться.',
      en: 'Your inventory holds the skins you won or bought: sell them at the catalog price (one by one or many at once) or use them in Upgrade and duels. In the Market you can buy a catalog skin for coins. Catalog prices update automatically and may change.',
    },
  },
  {
    q: { ru: 'VIP, рейкбек и бонусы', en: 'VIP, rakeback and bonuses' },
    a: {
      ru: 'За игру вы получаете XP и повышаете VIP-уровень: Bronze, Silver, Gold, Platinum, Diamond. Чем выше уровень, тем больше рейкбек (от 3% до 15%) и ежедневный бонус. Накопленный рейкбек забирается на странице VIP. Промокоды вводятся в профиле, по реферальной ссылке новый игрок получает бонус к первому пополнению.',
      en: 'Playing earns XP and raises your VIP level: Bronze, Silver, Gold, Platinum, Diamond. The higher the level, the bigger the rakeback (3% to 15%) and the daily bonus. Accumulated rakeback is claimed on the VIP page. Promo codes are entered in your profile; a new player who joins via a referral link gets a bonus on the first deposit.',
    },
  },
  {
    q: { ru: 'Что такое Provably Fair?', en: 'What is Provably Fair?' },
    a: {
      ru: 'Каждый результат вычисляется с помощью HMAC-SHA256 из Server Seed, Client Seed и Nonce. Вы можете сменить Client Seed и раскрыть Server Seed в окне Fairness в любое время и проверить любой исход самостоятельно.',
      en: 'Every outcome is generated using HMAC-SHA256 from your Server Seed, Client Seed and Nonce. You can rotate your Client Seed and reveal the Server Seed in the Fairness window at any time and verify any result yourself.',
    },
  },
  {
    q: { ru: 'Можно ли вывести скины в Steam?', en: 'Can I withdraw skins to Steam?' },
    a: {
      ru: 'Скины на сайте — виртуальные предметы. Сайт не обязан выводить их в Steam: вывод, если он доступен, зависит от наличия предметов, ограничений Steam и решения администрации. Для возможного вывода нужен действующий Steam Trade URL без ограничений обмена. Если у вас возникла проблема или вопрос по выводу, пишите в поддержку.',
      en: 'Skins on the site are virtual items. The site is not obliged to withdraw them to Steam: withdrawal, where available, depends on item availability, Steam restrictions and the administration’s decision. A valid Steam Trade URL without trade holds is needed for any withdrawal. If you have a problem or a question about withdrawals, contact support.',
    },
  },
];

const TERMS: Record<Lang, string[]> = {
  ru: [
    'Платформа предназначена исключительно для пользователей старше 18 лет и недоступна там, где такие игры запрещены законом. Вы сами отвечаете за соблюдение законов вашей страны.',
    'Монеты и скины на сайте — виртуальные предметы без гарантии денежной стоимости. Продажа скина происходит по цене каталога на момент операции; цены каталога могут изменяться.',
    'В случае любых проблем с выводом, балансом, играми, транзакциями или аккаунтом обращайтесь в поддержку (раздел «Поддержка»). Укажите ваш ник, номер игры или батла (его можно найти в «Истории» на странице Батлов) и описание проблемы. Решения администрации по обращениям являются окончательными.',
    'Все игровые результаты вычисляются на сервере по алгоритму Provably Fair (HMAC-SHA256) с прозрачной комиссией 5%. Анимации лишь показывают уже определённый результат.',
    'Падающая звезда (×2) и другие бонусные механики работают по правилам, описанным в FAQ; шансы и условия могут быть изменены администрацией для будущих игр.',
    'В дуэлях и батлах могут участвовать боты. Если батл удалён создателем или отменён до старта, взнос возвращается всем участникам. Начатая игра отмене и возврату не подлежит.',
    'Запрещены мультиаккаунты, использование ботов и скриптов, эксплуатация ошибок, мошенничество и передача аккаунта. Администрация вправе заблокировать аккаунт, аннулировать результаты и баланс, полученные нарушением правил.',
    'При технических сбоях или явных ошибках (неверная цена, ошибочное начисление) администрация вправе исправить или отменить затронутые операции.',
    'Сайт предоставляется «как есть». Администрация не несёт ответственности за убытки от использования сервиса, перебои в работе, действия Steam и сторонних площадок. Правила могут изменяться; продолжая пользоваться сайтом, вы соглашаетесь с актуальной версией.',
    'Сайт не обязан выводить скины или монеты из системы, в том числе в Steam или на сторонние ресурсы. Вывод, если он доступен, является дополнительной возможностью и может быть ограничен, отложен или отклонён (в том числе из-за ограничений Steam, отсутствия предмета, проверки аккаунта или технических причин). Для вывода нужен корректный действующий Steam Trade URL без ограничений обмена. В случае любых проблем с выводом пишите в поддержку.',
  ],
  en: [
    'The platform is for users aged 18 or older only and is unavailable where such games are prohibited. You are responsible for complying with the laws of your country.',
    'Coins and skins on the site are virtual items with no guaranteed monetary value. A skin is sold at the catalog price at the time of the operation; catalog prices may change.',
    'If you have any problem with withdrawals, your balance, games, transactions or account, please contact support (the “Support” section). Include your username, the game or battle number (find it in “History” on the Battles page) and a description of the problem. The administration’s decisions on requests are final.',
    'All game outcomes are computed server-side via Provably Fair HMAC-SHA256 with a transparent 5% house edge. Animations only reveal an outcome that has already been decided.',
    'The falling star (×2) and other bonus mechanics work as described in the FAQ; chances and conditions may be changed by the administration for future games.',
    'Bots may take part in duels and battles. If a battle is deleted by its creator or cancelled before it starts, the entry fee is refunded to everyone. A game that has started cannot be cancelled or refunded.',
    'Multiple accounts, bots and scripts, exploiting bugs, fraud and account sharing are prohibited. The administration may block an account and void results and balance obtained in breach of the rules.',
    'In case of technical failures or obvious errors (a wrong price, a mistaken credit) the administration may correct or cancel the affected operations.',
    'The service is provided “as is”. The administration is not liable for losses from using the service, outages, or the actions of Steam and third-party platforms. The rules may change; by continuing to use the site you accept the current version.',
    'The site is not obliged to withdraw skins or coins from the system, including to Steam or to any third-party service. Withdrawal, where available, is an additional option and may be limited, delayed or declined (including because of Steam restrictions, item unavailability, account review or technical reasons). A valid Steam Trade URL without trade holds is required for any withdrawal. In case of any problem with withdrawals, contact support.',
  ],
};

export function InfoModal({ tab, onClose }: InfoModalProps) {
  const language = useAppStore((s) => s.language);
  if (!tab) return null;

  const isRu = language === 'ru' || language === 'uk';
  const lang: Lang = isRu ? 'ru' : 'en';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="ui-card w-full max-w-2xl p-6 space-y-4 animate-fade-up max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-semibold text-bs-text">
            {tab === 'faq' && <HelpCircle className="w-5 h-5 text-bs-accent" />}
            {tab === 'support' && <LifeBuoy className="w-5 h-5 text-bs-accent" />}
            {tab === 'terms' && <FileText className="w-5 h-5 text-bs-accent" />}
            <span>{translate(language, tab)}</span>
          </div>
          <button onClick={onClose} className="text-bs-muted hover:text-bs-text cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {tab === 'faq' && (
          <div className="space-y-2 text-xs text-bs-muted leading-relaxed">
            {FAQ.map((f, i) => (
              <details key={i} className="group rounded-xl border border-bs-line bg-bs-bg/60 open:border-bs-line-strong">
                <summary className="flex items-center justify-between gap-3 cursor-pointer list-none p-3.5 font-semibold text-bs-text [&::-webkit-details-marker]:hidden">
                  <span>{f.q[lang]}</span>
                  <ChevronDown className="w-4 h-4 shrink-0 text-bs-muted transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-3.5 pb-3.5">{f.a[lang]}</p>
              </details>
            ))}
          </div>
        )}

        {tab === 'support' && (
          <div className="space-y-3 text-xs text-bs-muted leading-relaxed">
            <p>
              {isRu
                ? 'Если у вас возникли вопросы или проблемы с выводом скинов, транзакциями, Steam Trade URL, играми или аккаунтом, свяжитесь с нашей командой поддержки. Укажите ник, номер игры или батла и опишите ситуацию:'
                : 'If you have questions or problems with skin withdrawals, transactions, your Steam Trade URL, games or your account, reach out to our support team. Include your username, the game or battle number and a description of the situation:'}
            </p>
            <div className="rounded-xl border border-bs-line bg-bs-bg/60 p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-bs-text font-medium">
                <Mail className="w-4 h-4 text-bs-accent" />
                <span>support@skydrop.gg</span>
              </div>
              <span className="text-[11px] text-bs-dim">24/7</span>
            </div>
            <div className="rounded-xl border border-bs-line bg-bs-bg/60 p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-bs-text font-medium">
                <MessageCircle className="w-4 h-4 text-bs-accent" />
                <span>Discord Ticket Desk</span>
              </div>
              <span className="text-[11px] text-bs-dim">~10 min</span>
            </div>
          </div>
        )}

        {tab === 'terms' && (
          <div className="space-y-2.5 text-xs text-bs-muted leading-relaxed">
            {TERMS[lang].map((t, i) => (
              <p key={i}>
                <span className="font-semibold text-bs-text">{i + 1}.</span> {t}
              </p>
            ))}
          </div>
        )}

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold cursor-pointer"
        >
          {translate(language, 'gotIt')}
        </button>
      </div>
    </div>
  );
}
