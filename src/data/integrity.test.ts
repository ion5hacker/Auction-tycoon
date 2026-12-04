import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { routeOptions } from '../core/logistics/quote';
import { auctions, balance, banks, carriers, cars, currencies, countries, dealers, furniture, ports, makers, offices, perks, quests, branches, warehouses, tutorial, rivals, achievements, ranks, worldEvents, remarks, staffRoles, traits, characters, story, help, tips, contractTemplates } from './index';
import { dictionaries } from '../i18n';

const lists = { 'makers.json': makers, 'cars.json': cars, 'auctions.json': auctions, 'countries.json': countries, 'dealers.json': dealers, 'staff.json': staffRoles, 'traits.json': traits, 'remarks.json': remarks, 'offices.json': offices, 'furniture.json': furniture, 'perks.json': perks, 'ranks.json': ranks, 'quests.json': quests, 'branches.json': branches, 'warehouses.json': warehouses, 'tutorial.json': tutorial, 'rivals.json': rivals, 'achievements.json': achievements, 'events.json': worldEvents, 'banks.json': banks, 'currencies.json': currencies, 'ports.json': ports, 'carriers.json': carriers, 'characters.json': characters, 'story.json': story, 'help.json': help, 'tips.json': tips, 'contracts.json': contractTemplates };

describe('целостность данных', () => {
  it.each(Object.entries(lists))('%s: id уникальны', (_f, list) => {
    const ids = list.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('у каждой модели есть марка', () => {
    const ids = new Set(makers.map((m) => m.id));
    for (const c of cars) expect(ids, c.id).toContain(c.makerId);
  });

  it('спрос в cars ссылается на существующие страны', () => {
    const ids = new Set(countries.map((c) => c.id));
    for (const c of cars) for (const k of Object.keys(c.demand)) expect(ids, `${c.id}.demand.${k}`).toContain(k);
  });

  it('дилер живёт в существующей стране и берёт хотя бы одну модель', () => {
    const ids = new Set(countries.map((c) => c.id));
    for (const d of dealers) {
      expect(ids, d.id).toContain(d.countryId);
      expect(cars.some((c) => (c.demand[d.countryId] ?? 0) > 0), d.id).toBe(true);
    }
  });

  it('порты и перевозчики: ссылки целы, у каждой страны есть хотя бы один маршрут', () => {
    const portIds = new Set(ports.map((p) => p.id));
    for (const c of countries) {
      for (const id of c.ports) expect(portIds, `${c.id}.ports.${id}`).toContain(id);
      expect(routeOptions(c.id).length, c.id).toBeGreaterThan(0);
    }
    for (const c of carriers) for (const id of c.ports) expect(portIds, `${c.id}.ports.${id}`).toContain(id);
    for (const h of auctions) expect(Number.isFinite(h.pos.x + h.pos.y), h.id).toBe(true);
  });

  it('набор: 10 марок, 37 моделей (27 обычных и 10 JDM-легенд), 10 залов, Россия', () => {
    expect([makers.length, cars.length, cars.filter((c) => c.legend).length, auctions.length]).toEqual([10, 37, 10, 10]);
    expect(countries.map((c) => c.id)).toContain('russia');
  });

  it('у каждой марки есть модели', () => {
    for (const m of makers) expect(cars.some((c) => c.makerId === m.id), m.id).toBe(true);
  });

  it('все классы, которые берёт Россия, представлены моделями', () => {
    const russia = countries.find((c) => c.id === 'russia')!;
    for (const cls of russia.wantedClasses) expect(cars.some((c) => c.class === cls), cls).toBe(true);
  });

  it('balance: оценки лотов и множители цен согласованы', () => {
    expect(Object.keys(balance.lots.gradeWeights).sort()).toEqual(Object.keys(balance.market.gradeMultiplier).sort());
  });

  it('стартовых денег хватает хотя бы на одну машину вместе со сборами', () => {
    const cheapest = Math.min(...cars.map((c) => c.basePrice));
    const hall = auctions[0]!;
    expect(balance.startMoney).toBeGreaterThan(cheapest * 1.1 + hall.buyerFeeFlat + hall.recycleFee + hall.transferBase);
  });
});

describe('ID не переименовываются (замок)', () => {
  const lockPath = join(__dirname, 'locks', 'ids.json');
  const current: Record<string, string[]> = Object.fromEntries(
    Object.entries(lists).map(([f, l]) => [f, l.map((x) => x.id).sort()]),
  );

  it('все id из замка по-прежнему на месте (новые — можно, исчезнувшие — нет)', () => {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as Record<string, string[]>;
    for (const [file, ids] of Object.entries(lock)) {
      const missing = ids.filter((id) => !current[file]?.includes(id));
      expect(missing, `${file}: id удалены или переименованы — сейвы на них ссылаются`).toEqual([]);
    }
  });

  it('замок содержит все текущие id (обнови locks/ids.json при добавлении)', () => {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as Record<string, string[]>;
    for (const [file, ids] of Object.entries(current)) {
      expect(ids.filter((id) => !lock[file]?.includes(id)), `${file}: добавь id в locks/ids.json`).toEqual([]);
    }
  });
});

describe('balance.lots', () => {
  it('порядок оценок покрывает все веса, множители и таблицу дефектов', () => {
    const order = [...balance.lots.gradeOrder].sort();
    expect(Object.keys(balance.lots.gradeWeights).sort()).toEqual(order);
    expect(Object.keys(balance.lots.defects.countByGrade).sort()).toEqual(order);
    expect(Object.keys(balance.market.gradeMultiplier).sort()).toEqual(order);
  });
  it('оценки салона согласованы с множителями', () => {
    expect(Object.keys(balance.lots.interiorWeights).sort()).toEqual(Object.keys(balance.market.interiorMultiplier).sort());
  });
});

describe('ключи локализации для данных, которые UI собирает динамически', () => {
  const ru = dictionaries.ru;
  it('зоны кузова, типы дефектов и дни недели есть в ru.json', () => {
    const keys = [
      ...balance.lots.defects.zones.map((z) => `zone.${z}`),
      ...Object.keys(balance.lots.defects.typeWeights).map((t) => `defect.${t}`),
      ...[1, 2, 3, 4, 5, 6, 7].map((d) => `weekday.${d}`),
    ];
    expect(keys.filter((k) => !(k in ru))).toEqual([]);
  });
});

describe('падежные формы стран', () => {
  it('«в Россию» и «в России» заданы и различаются с именительным', () => {
    for (const c of countries) {
      const [nom, to, inn] = [c.nameKey, c.nameToKey, c.nameInKey].map((k) => dictionaries.ru[k]);
      expect(typeof to === 'string' && typeof inn === 'string', c.id).toBe(true);
      expect(new Set([nom, to, inn]).size, c.id).toBe(3);
    }
  });
});

describe('залы', () => {
  it('каждый день недели хоть один живой зал торгует; ранги — лестницей от 1 до 6', () => {
    for (let wd = 1; wd <= 7; wd++) expect(auctions.some((h) => h.mode !== 'tender' && h.weekdays.includes(wd)), `weekday ${wd}`).toBe(true);
    const ranks = new Set(auctions.map((h) => h.requires.rank ?? 1));
    for (let r = 1; r <= 6; r++) expect(ranks, `rank ${r}`).toContain(r);
  });

  it('характер зала ссылается на существующие классы; возраст — в пределах генератора', () => {
    const classes = new Set(cars.map((c) => c.class));
    for (const h of auctions) {
      for (const cls of Object.keys(h.classWeights ?? {})) expect(classes, `${h.id}.${cls}`).toContain(cls);
      if (h.ageYears) expect(h.ageYears.min, h.id).toBeLessThanOrEqual(h.ageYears.max);
    }
  });
});
