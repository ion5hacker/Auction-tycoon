import { describe, expect, it } from 'vitest';
import { characterById, characters, story, tutorial } from './index';
import { spriteManifest } from '../scene/assets';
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
    for (const c of characters) for (const e of c.emotions) expect(spriteManifest.sprites[`portrait_${c.id}_${e}`], `${c.id}_${e}`).toBeDefined();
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
});
