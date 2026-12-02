import { useEffect, useState } from 'preact/hooks';
import { characterById, sceneById } from '../../data';
import { t } from '../../i18n';
import type { StoryScene } from '../../schemas/story';
import { useGame } from '../../store/gameStore';
import { useStoryPrefs } from '../../store/storyPrefs';
import { CharacterPortrait } from './CharacterPortrait';
import { CutsceneView } from './Cutscene';

const CHAR_MS = 28;

/** Typing is decoration: off for reduced motion and where media queries are unavailable (tests). */
const typingOn = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The scene to show now: the head of the story queue. It waits while the player is bidding by hand
 * or the "while you were away" report is open, so it never covers a live auction. Off in settings — nothing is shown.
 */
export function useCurrentScene(): string | null {
  const enabled = useStoryPrefs((s) => s.enabled);
  const id = useGame((s) => {
    const id = s.game.story.queue[0];
    if (!id || s.report) return null;
    const busy = s.game.bidding.sessions.some((x) => x.by === 'player' && !x.dropped);
    return busy ? null : id;
  });
  return enabled ? id : null;
}

/** Story dialogue above the navigation: portrait, name, typed line; tap for the next line, or skip the whole scene. */
export function StoryDialog() {
  const sceneId = useCurrentScene();
  const scene = sceneId ? sceneById.get(sceneId) : undefined;
  if (!scene) return null;
  // A cutscene plays its animation instead of lines. key: a new scene starts fresh.
  if (scene.cutscene) return <CutsceneView key={scene.id} id={scene.id} cutscene={scene.cutscene} />;
  return <SceneView key={scene.id} scene={scene} />;
}

function SceneView({ scene }: { scene: StoryScene }) {
  const close = useGame((s) => s.closeScene);
  const [line, setLine] = useState(0);
  const [animate] = useState(typingOn);
  // Letters typed so far, tied to a line: a new line starts from zero without flashing the whole text first.
  const [typed, setTyped] = useState({ line: 0, n: 0 });
  const current = scene.lines[Math.min(line, scene.lines.length - 1)]!;
  const text = t(current.textKey);
  const shown = !animate ? text.length : typed.line === line ? typed.n : 0;
  const typing = shown < text.length;

  useEffect(() => {
    if (!animate) return;
    const timer = setInterval(
      () => setTyped((x) => (x.line !== line ? { line, n: 1 } : x.n >= text.length ? (clearInterval(timer), x) : { line, n: x.n + 1 })),
      CHAR_MS,
    );
    return () => clearInterval(timer);
  }, [animate, line, text]);

  const next = () => {
    if (typing) return setTyped({ line, n: text.length });
    if (line + 1 < scene.lines.length) setLine(line + 1);
    else close(scene.id);
  };
  const speaker = characterById.get(current.speaker);
  const name = speaker ? t(speaker.nameKey) : current.speaker;
  return (
    <section class="story" data-testid="story" data-scene={scene.id} data-line={line} aria-live="polite">
      <button class="story-body" data-testid="story-next" onClick={next} aria-label={t('story.next')}>
        <CharacterPortrait characterId={current.speaker} emotion={current.emotion} label={name} />
        <span class="story-text">
          <span class="story-name">{name}</span>
          <span class="story-line" data-testid="story-line">{typing ? text.slice(0, shown) : text}</span>
          <span class="story-more" aria-hidden="true">{line + 1 < scene.lines.length ? '▼' : '■'}</span>
        </span>
      </button>
      <button class="btn small story-skip" data-testid="story-skip" onClick={() => close(scene.id)}>
        {t('story.skip')}
      </button>
    </section>
  );
}
