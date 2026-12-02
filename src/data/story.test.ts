import { describe, expect, it } from 'vitest';
import { auctions, characterById, characters, dealers, rivals, staffRoles, story, tutorial, worldEvents } from './index';
import { spriteManifest } from '../scene/assets';
import { portraitSpriteId } from '../ui/story/CharacterPortrait';
import { dictionaries } from '../i18n';
import { STORY_EVENTS } from '../schemas/story';
import type { GameEventType } from '../core/events';

describe('сюжет: данные', () => {
  it('у каждой реплики есть говорящий и эмоция, для которой у него есть портрет', () => {
    for (const scene of story) {
      for (const line of scene.lines) {
        const c = characterById.get(line.speaker);
        expect(c, `${scene.id}: ${line.speaker}`).toBeDefined();
        expect(c!.emotions, `${scene.id}: ${line.speaker}/${line.emotion}`).toContain(line.emotion);
      }
    }
  });

  it('у каждого персонажа есть спрайт-портрет на каждую эмоцию', () => {
    for (const c of characters) for (const e of c.emotions) expect(spriteManifest.sprites[portraitSpriteId(c.id, e)], `${c.id}_${e}`).toBeDefined();
  });

  it('тексты реплик и имена есть в ru.json', () => {
    const keys = [...characters.map((c) => c.nameKey), ...story.flatMap((s) => s.lines.map((l) => l.textKey))];
    for (const k of keys) expect(dictionaries.ru[k], k).toBeDefined(); // полноту en сверяет i18n.test
  });

  it('триггеры обучения ссылаются на существующие шаги; у каждого шага есть сцена', () => {
    const steps = new Set(tutorial.map((s) => `tutorial:${s.id}`));
    for (const s of story) if (s.trigger.on.startsWith('tutorial:')) expect(steps, s.id).toContain(s.trigger.on);
    for (const step of steps) expect(story.some((s) => s.trigger.on === step), step).toBe(true);
  });

  it('события триггеров — настоящие типы событий систем', () => {
    // Компилятор проверяет, что каждое значение — тип события из core/events.ts.
    const typed: readonly GameEventType[] = STORY_EVENTS;
    expect(typed.length).toBeGreaterThan(0);
  });

  it('пролог есть и он важнее обучения', () => {
    const prologue = story.find((s) => s.trigger.on === 'start')!;
    expect(prologue.id).toBe('prologue');
    for (const s of story.filter((x) => x.trigger.on.startsWith('tutorial:'))) expect(prologue.priority).toBeGreaterThan(s.priority);
  });

  it('ссылки в триггерах на данные целы: дилеры, залы, мировые события, соперники; ранги — 2–6', () => {
    const ids: Record<string, Set<string>> = {
      dealerId: new Set(dealers.map((d) => d.id)),
      hallId: new Set(auctions.map((a) => a.id)),
      eventId: new Set(worldEvents.map((e) => e.id)),
      leader: new Set(rivals.map((r) => `rival:${r.id}`)),
      rivalId: new Set(rivals.map((r) => r.id)),
      roleId: new Set(staffRoles.map((r) => r.id)),
    };
    for (const s of story) {
      for (const [k, v] of Object.entries(s.trigger.match ?? {})) {
        if (k === 'rank') expect(v, s.id).toBeGreaterThanOrEqual(2);
        else if (ids[k]) expect(ids[k], `${s.id}.${k}`).toContain(v);
      }
    }
  });

  it('у каждого дилера есть сцена первой сделки, у каждого ранга 2–6 — сцена повышения', () => {
    for (const d of dealers) expect(story.some((s) => s.trigger.on === 'car.sold' && s.trigger.match?.dealerId === d.id), d.id).toBe(true);
    for (const r of rivals) expect(story.some((s) => s.trigger.on === 'rival.beaten' && s.trigger.match?.rivalId === r.id), r.id).toBe(true);
    for (let r = 2; r <= 6; r++) expect(story.some((s) => s.trigger.on === 'rank.up' && s.trigger.match?.rank === r), `rank ${r}`).toBe(true);
  });
});
