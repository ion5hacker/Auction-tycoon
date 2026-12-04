import { z } from 'zod';
import { effectSchema, idSchema, requiresSchema } from './common';
import { lotsBalanceSchema, marketBalanceSchema, ordersBalanceSchema, range } from './balanceTrade';

export const balanceSchema = z.object({
  startMoney: z.number().int().min(0),
  /** Лимит офлайн-прогресса, часы. */
  maxOfflineHours: z.number().positive(),
  /** Шаг реальных часов длиннее этого — «прыжок» (офлайн или перевод часов): сначала гасит долг перемотки (T9). */
  clockJumpSeconds: z.number().positive(),
  /** Офлайн-догон идёт шагами не длиннее этого (игровые минуты): штат, торги и доставка живут по дням, как в открытой игре. */
  catchUpStepMinutes: z.number().positive(),
  /** Опыт, нужный для перехода на уровень N (индекс 0 = уровень 2). */
  xpCurve: z.array(z.number().int().positive()).min(1),
  /** Автосейв не чаще, чем раз в N мс. */
  autosaveThrottleMs: z.number().int().positive(),
  /** Сколько дневных резервных копий сейва держать на устройстве (снимок раз в игровой день). */
  saveBackups: z.number().int().min(1),
  /** Длина игрового дня в минутах реального времени (аукционный день). */
  dayLengthMinutes: z.number().positive(),
  /** Игровой календарь для сезонов: месяц первого дня и сколько игровых дней длится месяц. */
  calendar: z.object({ startMonth: z.number().int().min(1).max(12), daysPerMonth: z.number().int().positive() }),
  /** За сколько минут до смены дня шапка подсвечивает «день заканчивается». */
  dayEndWarnMinutes: z.number().positive(),
  /** Генератор лотов. */
  lots: lotsBalanceSchema,
  /** Модель рыночной цены. */
  market: marketBalanceSchema,
  /** Живые торги: NPC-покупатели. */
  bidding: z.object({
    npcCount: z.object({ min: z.number().int().min(0), max: z.number().int().min(0) }),
    /** Лимит NPC как доля реальной рыночной цены лота. */
    limitShare: range,
    /** Задержка реакции NPC на чужую ставку, мс: агрессивные быстрее (min), осторожные медленнее (max). */
    reactionMs: z.object({ min: z.number().positive(), max: z.number().positive() }),
    /** Случайный разброс задержки, доля (±). */
    reactionJitter: z.number().min(0).max(0.9),
    /** Через сколько мс автоставка (лимит игрока) отвечает на чужую ставку. */
    autoBidDelayMs: z.number().positive(),
  }),
  /** Переговоры с продавцом по лотам, не дошедшим до резерва. */
  negotiation: z.object({
    /** Сколько предложений игрок может сделать. */
    rounds: z.number().int().positive(),
    /** Сколько минут переговоры открыты после торгов. */
    validMinutes: z.number().positive(),
    /** Предложение ниже этой доли резерва не принимается никогда. */
    lowballShare: z.number().min(0).max(1),
    /** Встречное предложение: резерв + до этой доли сверху. */
    counterMargin: z.number().min(0).max(0.5),
  }),
  /** Продажа дилерам: цена, торг, журналы. */
  sales: z.object({
    /** Во сколько раз цена в стране экспорта выше рыночной цены в Японии. */
    exportPremium: z.number().positive(),
    /** Множитель цены, если страна не берёт этот класс машин. */
    wrongClassFactor: z.number().min(0).max(1),
    /** Надбавка дилера за машину любимого класса (`likes` в dealers.json). */
    likedBonus: z.number().min(0).max(0.5),
    /** Скидка за каждый год вне предпочтительного возраста страны, доля. */
    agePenaltyPerYear: z.number().min(0).max(0.3),
    /** Минимальный множитель возраста. */
    ageFloor: z.number().min(0).max(1),
    /** Первое предложение дилера как доля его потолка. */
    opening: range,
    /** Какую долю разрыва до потолка дилер добавляет после отказа. */
    raiseShare: z.number().min(0).max(1),
    rounds: z.number().int().positive(),
    /** Сколько минут предложение дилера открыто. */
    validMinutes: z.number().positive(),
    /** Сколько последних сделок хранить в журнале. */
    journalLimit: z.number().int().positive(),
    /** Сколько игровых дней хранить записи книги учёта (для сводок). */
    ledgerKeepDays: z.number().int().positive(),
  }),
  /** Штат и офис. */
  staff: z.object({
    /** Зарплата растёт с уровнем: базовая × (1 + доля × (уровень − 1)). */
    salaryGrowthPerLevel: z.number().min(0),
    /** Сколько черт у нового сотрудника. */
    traitsPerHire: range,
    /**
     * Выгорание биддеров: за день каждый получает долю взятых поручений по своим «местам» (лотам сразу).
     * Сверх нормы `comfortLotsPerDay` × мест — усталость `fatiguePerLot` за лот, просроченное поручение — `fatiguePerOverdue`;
     * день без перегрузки снимает `recoveryPerDay`. С `tiredAt` — устал (бонусы уровня выключены, эффекты × `tiredEffectFactor`),
     * на `quitAt` — уходит. Отпуск `restDays` игровых дней обнуляет усталость.
     */
    burnout: z.object({
      comfortLotsPerDay: z.number().positive(),
      fatiguePerLot: z.number().min(0),
      fatiguePerOverdue: z.number().min(0),
      recoveryPerDay: z.number().min(0),
      tiredAt: z.number().positive().max(100),
      quitAt: z.number().positive().max(100),
      tiredEffectFactor: z.number().min(0).max(1),
      restDays: z.number().positive(),
    }),
  }),
  /** Замечания инспектора в листе лота. */
  remarks: z.object({
    /** Шанс подсказки, если машина хуже оценки. */
    hintChance: z.number().min(0).max(1),
    /** Шанс подсказки «всё хорошо», если машина лучше оценки. */
    goodHintChance: z.number().min(0).max(1),
    /** Шанс ложной тревоги у машины без скрытых проблем. */
    falseAlarmChance: z.number().min(0).max(1),
    /** Сколько нейтральных замечаний добавляется. */
    noise: z.object({ min: z.number().int().min(0), max: z.number().int().min(0) }),
  }),
  /** Офис. */
  office: z.object({
    /** Какую долю цены возвращает продажа мебели. */
    refundShare: z.number().min(0).max(1),
  }),
  /** Опыт за события. Уровень растёт по `xpCurve`; за каждый уровень — одно очко перков. */
  xpRewards: z.object({
    lotWon: z.number().int().min(0),
    carSold: z.number().int().min(0),
    /** Добавка за продажу с прибылью. */
    profitableSale: z.number().int().min(0),
  }),
  /** Кредиты. */
  loans: z.object({
    /** Суммы кредита и погашения кратны этому шагу (кроме полного погашения), йены. */
    step: z.number().int().positive(),
    /** Во сколько раз растёт ставка по просроченному кредиту. */
    overdueMultiplier: z.number().min(1),
    /** Сколько дней просрочки до приостановки аккредитации. */
    graceDays: z.number().int().min(0),
  }),
  /** Доверие дилеров: растёт от сделок, уровни дают бонусы. */
  trust: z.object({
    gainPerSale: z.number().int().min(0),
    max: z.number().int().positive(),
    /** Уровни по возрастанию порога: первый — с нуля. */
    levels: z
      .array(
        z.object({
          min: z.number().int().min(0),
          /** Множитель бюджета дилера на одну машину. */
          budgetMult: z.number().min(1),
          /** Добавка к доле первого предложения от потолка. */
          openingBonus: z.number().min(0).max(0.2),
          /** Множитель задержки оплаты. */
          payDelayMult: z.number().min(0).max(1),
        }),
      )
      .min(1),
  }),
  /** Колебание курсов валют. */
  fx: z.object({
    /** Какую долю отклонения от базового курса возвращает дрейф за день (0 — блуждание без возврата). */
    reversion: z.number().min(0).max(1),
    /** Курс не уходит от базового дальше этой доли (±). */
    maxDeviation: z.number().min(0).max(0.9),
  }),
  /** Логистика. */
  logistics: z.object({
    /** Стоимость перегона от зала до порта, йены за километр. */
    transferPerKm: z.number().min(0),
    /** Размер повреждения при перевозке: доля цены, которую теряет машина при продаже. */
    damage: z.object({ minShare: z.number().min(0).max(1), maxShare: z.number().min(0).max(1) }),
  }),
  /** Биддер: очередь поручений. */
  bidder: z.object({
    /** Сколько поручений может ждать в очереди. */
    maxOrders: z.number().int().positive(),
    /** На сколько игровых дней вперёд можно поручить лот (ближайшие торги зала); 0 — только сегодня. */
    daysAhead: z.number().int().min(0),
  }),
  /** Соперники: с какого момента и как часто садятся за торги. */
  rivals: z.object({
    requires: requiresSchema,
    baseChance: z.number().min(0).max(1),
    favoriteMult: z.number().min(1),
    /** Охота: модель, которую игрок выиграл `minWins` раз среди последних `memory` побед, — шанс сесть ×chanceMult, предел +limitBonus. */
    hunt: z.object({ memory: z.number().int().min(1), minWins: z.number().int().min(1), chanceMult: z.number().min(1), limitBonus: z.number().min(0).max(0.5) }),
    /** Цена покупки вне глаз игрока: базовая цена модели × доля из диапазона. */
    buyPrice: z.object({ min: z.number().positive(), max: z.number().positive() }),
    /** Сколько пропущенных дней кошельки и фоновые покупки догоняют за раз. */
    catchUpDays: z.number().int().min(1),
  }),
  /** Прогноз расходов (C2): меньше стольких дней запаса — предупреждение при найме и переезде. */
  finance: z.object({ runwayWarnDays: z.number().int().min(1) }),
  /**
   * Штат, который работает сам (core/crew): доля оценки дилера, на которую рассчитывают (дилер платит ниже потолка),
   * надбавка, которую агент просит сверх предложения, и задания новых закупщика и агента по умолчанию.
   */
  crew: z.object({
    resaleShare: z.number().min(0.5).max(1),
    askMarkup: z.number().min(1).max(1.5),
    buy: z.object({ maxPrice: z.number().int().min(0), margin: z.number().min(0).max(0.9), minGrade: z.string() }),
    sell: z.object({ minMargin: z.number().min(-0.5).max(1) }),
    /** Сколько последних дел штата хранит лента в «Штате». */
    logSize: z.number().int().min(1).max(50),
  }),
  /** Гараж-коллекция: эффекты за каждую разную модель, оставленную себе (не больше `maxModels` моделей). */
  collection: z.object({ perModel: z.array(effectSchema).min(1), maxModels: z.number().int().min(1) }),
  /** Ежедневные задания: с какого момента и сколько в день. */
  /** Сюжет: сколько сцен может ждать показа (офлайн-догон не высыпает весь сюжет; лишние, менее важные, пропускаются). */
  /**
   * `postcards` — открытки Гэна после сцены `afterScene` (финал): по одной раз в `everyDays` игровых дней, пока не кончатся.
   */
  story: z.object({ maxQueue: z.number().int().min(1), postcards: z.object({ afterScene: idSchema, everyDays: z.number().int().min(1) }) }),
  /**
   * Мошенничество с лотами: шанс, что у лота подвох, виды с весом и потерей цены (когда дилер вскрыл);
   * `inspectorChance` — с какой вероятностью инспектор замечает подвох до торгов (× эффект `fraudDetection`).
   */
  fraud: z.object({
    chance: z.number().min(0).max(1),
    types: z.object({
      rolled_back_odometer: z.object({ weight: z.number().min(0), loss: z.number().min(0).max(1) }),
      rebuilt_body: z.object({ weight: z.number().min(0), loss: z.number().min(0).max(1) }),
      flood: z.object({ weight: z.number().min(0), loss: z.number().min(0).max(1) }),
    }),
    inspectorChance: z.number().min(0).max(1),
  }),
  /** Страховка груза: цена — доля полной стоимости машины; возмещает потерю цены от повреждения в пути. */
  insurance: z.object({ rate: z.number().min(0).max(1) }),
  /**
   * Хранение: машина на складе в Японии и прибывшая непроданная машина бесплатны `freeDays` дней простоя, потом платят
   * за каждый день (иены; × стат `storage`). Платится при выходе со стоянки: при отправке и из выручки дилера.
   */
  storage: z.object({ freeDays: z.number().int().min(0), japanPerDay: z.number().int().min(0), abroadPerDay: z.number().int().min(0) }),
  /**
   * Контейнер: `slots` машин в одну страну через один порт одним перевозчиком. Фрахт контейнера = `slots` × фрахт ро-ро ×
   * `freightShare` — полный выходит дешевле за машину, неполный платит за весь контейнер. Открывается по `requires`.
   */
  container: z.object({ slots: z.number().int().min(2), freightShare: z.number().positive().max(1), requires: requiresSchema }),
  /**
   * Ремонт. `grade` — подготовка на складе в Японии: оценка на шаг выше (и видимая, и истинная), цена растёт в той же
   * пропорции; доступна от `minGrade` до оценки ниже `maxGrade`; стоит `costShare` прироста цены + `flat`.
   * `damage` — ремонт повреждения в пути после прибытия: `costShare` потерянной цены (доля полной стоимости машины).
   */
  repair: z.object({
    grade: z.object({ minGrade: z.string(), maxGrade: z.string(), costShare: z.number().min(0), flat: z.number().int().min(0), days: z.number().positive() }),
    damage: z.object({ costShare: z.number().min(0), days: z.number().positive() }),
  }),
  /** Карточка сделки «Поделиться»: предлагается при прибыли не ниже `minProfit` (йены) или при рекорде журнала. */
  share: z.object({ minProfit: z.number().int().positive() }),
  /**
   * Арест на таможне: шанс на прибывшую машину (× стат `customsRisk`), сколько игровых дней держат, штраф за немедленный выпуск
   * (доля полной стоимости машины); с юристом срок и штраф × `lawyerMult`.
   */
  customs: z.object({ seizeChance: z.number().min(0).max(1), holdDays: z.number().positive(), fineShare: z.number().min(0).max(1), lawyerMult: z.number().min(0).max(1) }),
  /** Доска объявлений дилеров: из каких оценок выбирается «не хуже», салон типичной машины для цены, надбавка за машину под объявление. */
  board: z.object({ grades: z.array(z.string()).min(1), interiorGrade: z.string(), premium: z.number().min(0).max(1) }),
  quests: z.object({ requires: requiresSchema, perDay: z.number().int().positive() }),
  /** Сводка «пока тебя не было»: показывать, если игрока не было дольше этого, минуты. */
  offlineReport: z.object({ minAwayMinutes: z.number().positive() }),
  /** Облако: не чаще раза в N мс отправлять локальный сейв. */
  cloudPushThrottleMs: z.number().int().positive(),
  /** Мировые события: с какого момента и как часто. */
  events: z.object({ requires: requiresSchema, chancePerDay: z.number().min(0).max(1) }),
  /** Тендерные залы: конкуренты подают закрытые заявки, занижая свой лимит; сколько заявок можно держать. */
  tender: z.object({ shade: range, maxBids: z.number().int().positive() }),
  /** Заказы дилеров по описанию и по номеру лота. */
  orders: ordersBalanceSchema,
  /**
   * Крупные контракты: открываются по `requires`; новое предложение — раз в `everyDays` дней, пока предложений меньше
   * `maxOffered`; принять — за `offerDays`; одновременно не больше `maxActive`. Машина — по рынку × (1 + `premium`);
   * выполнил — залог назад и бонус `bonusShare` от выплаченного; сорвал — залог потерян и `reputationLoss` репутации.
   */
  contracts: z.object({
    requires: requiresSchema,
    everyDays: z.number().int().min(1),
    maxOffered: z.number().int().min(1),
    maxActive: z.number().int().min(1),
    offerDays: z.number().int().min(1),
    premium: z.number().min(0),
    bonusShare: z.number().min(0),
    reputationLoss: z.number().int().min(0),
  }),
  /** Комиссия посредника на ранге 1 (доля от ставки). */
  intermediaryCommissionRate: z.number().min(0).max(1),
});

export type Balance = z.infer<typeof balanceSchema>;
