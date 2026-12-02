import { workLeft, workPerDay } from '../../core/crew/run';
import { meetsRequires } from '../../core/requires';
import type { GameState } from '../../core/state';
import { auctions, balance, cars, countries } from '../../data';
import type { BuyTask, Employee, SellTask } from '../../schemas/staff';
import { t } from '../../i18n';
import { formatPercent, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

const PRICES = [500_000, 1_000_000, 1_500_000, 2_000_000, 3_000_000, 5_000_000, 8_000_000];
const MARGINS = [0, 0.05, 0.1, 0.15, 0.2, 0.3];
const FLOORS = [-0.1, 0, 0.05, 0.1, 0.2, 0.3];
const CLASSES = [...new Set(cars.map((c) => c.class))];

/** Patch onto the employee's current task in the store (not the rendered copy): quick edits in a row do not undo each other. */
function patchTask<T extends BuyTask | SellTask>(employeeId: string, patch: Partial<T>): void {
  const { game, setStaffTask } = useGame.getState();
  const cur = game.staff.hired.find((x) => x.id === employeeId)?.task;
  if (cur) setStaffTask(employeeId, { ...cur, ...patch } as T);
}

function Field({ label, value, onChange, options, testId }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; testId: string }) {
  return (
    <label class="filter">
      <span>{label}</span>
      <select class="select" value={value} data-testid={testId} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

/** Buyer's rule: hall, car classes (none picked — any), grade from, bid cap and the margin they keep. */
function BuyEditor({ game, e, task }: { game: GameState; e: Employee; task: BuyTask }) {
  const set = (patch: Partial<BuyTask>) => patchTask<BuyTask>(e.id, patch);
  const halls = auctions.filter((h) => h.mode === 'live' && (game.halls.joined.includes(h.id) || h.id === task.hallId));
  const toggle = (c: string) => {
    const cur = useGame.getState().game.staff.hired.find((x) => x.id === e.id)?.task;
    const classes = cur?.kind === 'buy' ? cur.classes : task.classes;
    set({ classes: classes.includes(c) ? classes.filter((x) => x !== c) : [...classes, c] });
  };
  return (
    <div class="filters" data-testid={`task-${e.id}`}>
      <Field label={t('crew.hall')} value={task.hallId} testId={`task-hall-${e.id}`} onChange={(v) => set({ hallId: v })} options={halls.map((h) => [h.id, t(h.nameKey)])} />
      <Field label={t('crew.minGrade')} value={task.minGrade} testId={`task-grade-${e.id}`} onChange={(v) => set({ minGrade: v })} options={balance.lots.gradeOrder.map((g) => [g, g])} />
      <Field label={t('crew.maxPrice')} value={String(task.maxPrice)} testId={`task-price-${e.id}`} onChange={(v) => set({ maxPrice: Number(v) })} options={[...new Set([...PRICES, task.maxPrice])].sort((a, b) => a - b).map((p) => [String(p), formatYen(p)])} />
      <Field label={t('crew.margin')} value={String(task.margin)} testId={`task-margin-${e.id}`} onChange={(v) => set({ margin: Number(v) })} options={[...new Set([...MARGINS, task.margin])].sort((a, b) => a - b).map((m) => [String(m), formatPercent(m)])} />
      <span class="lot-sub">{t(task.classes.length ? 'crew.classes' : 'crew.classesAny')}</span>
      <div class="chips">
        {CLASSES.map((c) => (
          <button key={c} class="btn small chip" aria-pressed={task.classes.includes(c)} data-testid={`task-class-${e.id}-${c}`} onClick={() => toggle(c)}>
            {t(`car.class.${c}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Sales agent's country and the floor: never sells below the car's costs × (1 + floor). */
function SellEditor({ game, e, task }: { game: GameState; e: Employee; task: SellTask }) {
  const set = (patch: Partial<SellTask>) => patchTask<SellTask>(e.id, patch);
  const open = countries.filter((c) => meetsRequires(game, c.requires) || c.id === task.countryId);
  return (
    <div class="filters" data-testid={`task-${e.id}`}>
      <Field label={t('crew.country')} value={task.countryId} testId={`task-country-${e.id}`} onChange={(v) => set({ countryId: v })} options={open.map((c) => [c.id, t(c.nameKey)])} />
      <Field label={t('crew.floor')} value={String(task.minMargin)} testId={`task-floor-${e.id}`} onChange={(v) => set({ minMargin: Number(v) })} options={[...new Set([...FLOORS, task.minMargin])].sort((a, b) => a - b).map((m) => [String(m), formatPercent(m)])} />
    </div>
  );
}

/** What a working employee does by themselves: today's count and, for buyers and agents, their task to edit. */
export function CrewWork({ e }: { e: Employee }) {
  const game = useGame((s) => s.game);
  const per = workPerDay(e);
  if (per === 0) return null;
  return (
    <>
      <span class="lot-sub" data-testid={`work-${e.id}`}>{t('crew.today', { done: per - workLeft(game, e), total: per })}</span>
      {e.task?.kind === 'buy' && <BuyEditor game={game} e={e} task={e.task} />}
      {e.task?.kind === 'sell' && <SellEditor game={game} e={e} task={e.task} />}
    </>
  );
}
