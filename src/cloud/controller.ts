import type { SupabaseClient } from '@supabase/supabase-js';
import { isReadableSave, parseSave } from '../save/codec';
import type { SaveBackend, SaveRecord } from '../save/types';
import { DEFAULT_SLOT } from '../save/types';
import { useCloud } from '../store/cloudStore';
import { ensureAnonymous, linkEmail, signInWithEmail } from './auth';
import { SupabaseBackend } from './supabaseBackend';
import { CloudSync, summarize, type SyncChoice, type SyncOutcome } from './sync';
import type { GameState } from '../core/state';

export interface CloudHooks {
  /** Облачный сейв стал текущей игрой (при загрузке или по выбору игрока). */
  onPulled(state: GameState): void;
}

/** Склейка: вход, синк и состояние для UI. Всё необязательное: без сети игра работает как раньше. */
export class CloudController {
  private sync: CloudSync;
  private pending: { local: SaveRecord; cloud: SaveRecord } | null = null;
  private busy = false;

  constructor(
    local: SaveBackend,
    private readonly hooks: CloudHooks,
    /** Клиент Supabase передаётся снаружи: библиотеку грузит `import()` в boot, она не входит в стартовый бандл. */
    private readonly client: SupabaseClient,
    slot: string = DEFAULT_SLOT,
  ) {
    this.sync = new CloudSync(local, new SupabaseBackend(client), slot, isReadableSave);
  }

  /** Вход (анонимный, если ещё нет сессии) и первый синк. Не бросает. */
  async start(): Promise<void> {
    const ui = useCloud.getState();
    ui.set({ status: 'syncing' });
    try {
      const auth = await ensureAnonymous(this.client);
      if (!auth.ok) throw new Error(auth.error);
      const { data } = await this.client.auth.getUser();
      ui.set({ email: data.user?.email ?? null });
      await this.run(true);
    } catch (err) {
      console.error('cloud start failed', err);
      ui.set({ status: 'error' });
    }
  }

  /** Фоновый синк во время игры: только отправка локального, чужое поверх игры не подставляется. */
  async push(): Promise<void> {
    if (this.busy || useCloud.getState().conflict) return;
    try {
      await this.run(false);
    } catch (err) {
      console.error('cloud push failed', err);
      useCloud.getState().set({ status: 'error' });
    }
  }

  private async run(allowPull: boolean): Promise<void> {
    this.busy = true;
    try {
      await this.apply(await this.sync.sync({ allowPull }));
    } finally {
      this.busy = false;
    }
  }

  private async apply(out: SyncOutcome): Promise<void> {
    const ui = useCloud.getState();
    switch (out.kind) {
      case 'pulled':
        this.hooks.onPulled(parseSave(out.record.data));
        ui.set({ status: 'ok', conflict: null });
        break;
      case 'conflict':
        this.pending = { local: out.local, cloud: out.cloud };
        ui.set({ status: 'ok', conflict: { local: summarize(out.local), cloud: summarize(out.cloud) } });
        break;
      case 'cloud_newer':
        ui.set({ status: 'newer' });
        break;
      default:
        ui.set({ status: 'ok' });
    }
  }

  /** Игрок выбрал, чей сейв оставить. */
  async resolve(choice: SyncChoice): Promise<void> {
    if (!this.pending) return;
    const { local, cloud } = this.pending;
    this.pending = null;
    try {
      await this.apply(await this.sync.resolve(choice, local, cloud));
      useCloud.getState().set({ conflict: null });
    } catch (err) {
      console.error('cloud resolve failed', err);
      this.pending = { local, cloud };
      useCloud.getState().set({ status: 'error' });
    }
  }

  /** Привязать почту к текущему (анонимному) игроку. */
  async link(email: string): Promise<void> {
    const r = await linkEmail(this.client, email, location.href.split('#')[0]!);
    useCloud.getState().set({ notice: r.ok ? 'sent' : 'error' });
  }

  /** Вход под уже привязанной почтой (например, на новом устройстве). */
  async signIn(email: string): Promise<void> {
    const r = await signInWithEmail(this.client, email, location.href.split('#')[0]!);
    useCloud.getState().set({ notice: r.ok ? 'sent' : 'error' });
  }
}

/** Единственный контроллер приложения (создаётся в boot). */
export let cloud: CloudController | null = null;
export const setCloud = (c: CloudController | null): void => {
  cloud = c;
};
