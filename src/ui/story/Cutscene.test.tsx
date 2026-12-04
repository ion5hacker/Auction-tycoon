// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { applyAction } from '../../core/game';
import { offices, staffRoleById, staffRoles, story } from '../../data';
import { spriteManifest } from '../../scene/assets';
import { t } from '../../i18n';
import { cutsceneTiming, darknessAt } from './Cutscene';

const $ = (root: Element, id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const T0 = 5_000_000;

function mountWith(queue: string[]) {
  time.now = () => T0;
  const s = createInitialState('cut-ui', T0);
  useGame.setState({ game: { ...s, office: { ...s.office, level: 2 }, story: { seen: ['prologue'], queue, postcardDay: null } }, tab: 'office', saveEnabled: false, report: null });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

afterEach(() => {
  cutsceneTiming.ms = 2600;
});

describe('катсцены: данные', () => {
  it('у каждого покупного офиса и каждой нанимаемой роли — катсцена; у роли есть портрет', () => {
    for (const o of offices.filter((x) => x.level >= 2)) expect(story.some((s) => s.cutscene?.kind === 'office' && s.cutscene.office === o.id && s.trigger.match?.level === o.level), o.id).toBe(true);
    for (const r of staffRoles.filter((x) => !x.retired)) {
      expect(story.some((s) => s.cutscene?.kind === 'hire' && s.cutscene.role === r.id && s.trigger.match?.roleId === r.id), r.id).toBe(true);
      expect(spriteManifest.sprites[`portrait_role_${r.id}`], r.id).toBeDefined();
    }
  });
  it('найм: сначала катсцена, потом сцена-диалог; переезд — катсцена офиса', () => {
    const s0 = { ...createInitialState('cut', 0), rank: 3, money: 10_000_000, tutorial: { skipped: true, reached: 99 }, story: { seen: ['prologue'], queue: [], postcardDay: null } };
    const hired = applyAction({ ...s0, office: { ...s0.office, level: 2 } }, { type: 'staff.hire', roleId: 'logistician' }).state;
    expect(hired.story.queue.slice(0, 2)).toEqual(['cut_hire_logistician', 'hire_logistician']);
    const moved = applyAction(s0, { type: 'office.upgrade' }).state;
    expect(moved.story.queue).toContain('cut_office_room');
  });
  it('свет включается ступенями от темноты до нуля', () => {
    expect(darknessAt(0)).toBe(1);
    expect(darknessAt(10_000)).toBe(0);
    const steps = new Set(Array.from({ length: 40 }, (_, i) => darknessAt(i * 30)));
    expect(steps.size).toBeGreaterThan(8);
  });
});

describe('катсцены: экран', () => {
  it('найм: карточка с ролью и штампом; закрывается сама', async () => {
    cutsceneTiming.ms = 50;
    const root = mountWith(['cut_hire_buyer']);
    expect($(root, 'cutscene')!.dataset.kind).toBe('hire');
    expect($(root, 'cutscene')!.textContent).toContain(t(staffRoleById.get('buyer')!.nameKey));
    expect($(root, 'cutscene')!.textContent).toContain(t('cut.hired'));
    expect($(root, 'story')).toBeNull(); // вместо диалога
    await vi.waitFor(() => expect(useGame.getState().game.story.seen).toContain('cut_hire_buyer'));
  });
  it('офис: сцена и название; тап — пропуск, дальше следующая сцена очереди', async () => {
    const root = mountWith(['cut_office_room', 'hire_buyer']);
    expect($(root, 'cutscene')!.dataset.kind).toBe('office');
    expect($(root, 'cutscene')!.textContent).toContain(t(offices.find((o) => o.id === 'room')!.nameKey));
    $(root, 'cutscene-skip')!.click();
    await vi.waitFor(() => expect($(root, 'story')).not.toBeNull());
    expect($(root, 'cutscene')).toBeNull();
  });
});
