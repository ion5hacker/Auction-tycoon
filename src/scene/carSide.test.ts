import { describe, expect, it } from 'vitest';
import { balance, cars } from '../data';
import { bodyColorOf } from '../core/lots/color';
import type { Defect } from '../core/lots/types';
import ru from '../i18n/ru.json';
import en from '../i18n/en.json';
import { palette, sceneData, spriteManifest } from './assets';
import { carSpriteId, defectMarks, spriteBox } from './carSide';
import { drawSprite, type Painter } from './draw';

const defect = (code: string, zone: string): Defect => ({ code, zone }) as Defect;

describe('машина сбоку: ассеты', () => {
  it('у каждого класса машин есть спрайт сбоку одного размера, кузов перекрашиваемый', () => {
    const classes = new Set(cars.map((c) => c.class));
    const sizes = new Set<string>();
    for (const cls of classes) {
      const id = carSpriteId(cls, spriteManifest);
      expect(id, cls).toBe(`car_${cls}`);
      const rows = spriteManifest.sprites[id]!.rows;
      sizes.add(`${rows[0]!.length}x${rows.length}`);
      expect(rows.join(''), cls).toMatch(/z/);
    }
    expect(sizes.size).toBe(1);
    expect(carSpriteId('unknown', spriteManifest)).toBe('car_sedan');
  });
  it('у каждого типа дефекта есть накладка, у каждой зоны кузова — точка на спрайте', () => {
    for (const type of Object.keys(balance.lots.defects.typeWeights)) expect(spriteManifest.sprites[`defect_${type}`], type).toBeDefined();
    for (const zone of balance.lots.defects.zones) expect(sceneData.carZones[zone], zone).toBeDefined();
  });
  it('у каждого цвета кузова есть название на всех языках', () => {
    for (const c of balance.lots.bodyColors) for (const [loc, dict] of Object.entries({ ru, en } as Record<string, Record<string, unknown>>)) expect(dict[`color.${c.id}`], `${loc} ${c.id}`).toBeDefined();
  });
});

describe('цвет кузова', () => {
  it('детерминирован по id лота и распределён по весам', () => {
    expect(bodyColorOf({ id: 'tokyo-3-17' })).toBe(bodyColorOf({ id: 'tokyo-3-17' }));
    const n = 4000;
    const count = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const c = bodyColorOf({ id: `lot-${i}` }).id;
      count.set(c, (count.get(c) ?? 0) + 1);
    }
    const total = balance.lots.bodyColors.reduce((s, c) => s + c.weight, 0);
    for (const c of balance.lots.bodyColors) expect(Math.abs((count.get(c.id) ?? 0) / n - c.weight / total), c.id).toBeLessThan(0.03);
  });
});

describe('накладки дефектов', () => {
  const rows = spriteManifest.sprites.car_sedan!.rows;
  const W = rows[0]!.length;
  it('ложатся в рамку машины; передний бампер левее заднего, крыша выше дверей', () => {
    const box = spriteBox(rows);
    const marks = defectMarks(balance.lots.defects.zones.map((z) => defect('A1', z)), rows, spriteManifest);
    expect(marks).toHaveLength(balance.lots.defects.zones.length);
    const size = spriteManifest.sprites.defect_A!.rows.length;
    for (const m of marks) {
      expect(m.x).toBeGreaterThanOrEqual(0);
      expect(m.x + size).toBeLessThanOrEqual(W);
      expect(m.y).toBeGreaterThanOrEqual(Math.max(0, box.y0 - size));
      expect(m.y + size).toBeLessThanOrEqual(rows.length);
    }
    const at = (zone: string) => marks.find((m) => m.zone === zone)!;
    expect(at('front_bumper').x).toBeLessThan(at('rear_bumper').x);
    expect(at('roof').y).toBeLessThan(at('left_front_door').y);
  });
  it('несколько дефектов в одной точке сдвигаются; накладка — по типу; неизвестная зона пропускается', () => {
    const marks = defectMarks([defect('U2', 'left_front_door'), defect('A1', 'right_front_door'), defect('X', 'nowhere')], rows, spriteManifest);
    expect(marks.map((m) => m.id)).toEqual(['defect_U', 'defect_A']);
    expect(marks[1]!.x).toBe(marks[0]!.x + spriteManifest.sprites.defect_A!.rows.length);
    expect(marks[1]!.y).toBe(marks[0]!.y);
  });
});

describe('перекраска спрайта', () => {
  it('символы кузова берут цвет из оттенков, остальные — из палитры манифеста', () => {
    const fills: string[] = [];
    const ctx: Painter = { fillStyle: '', fillRect: () => fills.push(String(ctx.fillStyle)), clearRect: () => {} };
    const manifest = { palette: { ...spriteManifest.palette }, sprites: { t: { rows: ['yzqP'] } } };
    drawSprite(ctx, 't', 0, 0, palette, manifest, { y: '#111111', z: '#222222', q: '#333333' });
    expect(fills).toEqual(['#111111', '#222222', '#333333', spriteManifest.palette.P]);
    fills.length = 0;
    drawSprite(ctx, 't', 0, 0, palette, manifest);
    expect(fills.slice(0, 3)).toEqual([spriteManifest.palette.y, spriteManifest.palette.z, spriteManifest.palette.q]);
  });
});
