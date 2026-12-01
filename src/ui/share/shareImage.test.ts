// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { shareImage } from './shareImage';

const blob = () => new Blob(['png'], { type: 'image/png' });
const nav = (o: Partial<Navigator>) => o as Navigator;

describe('поделиться картинкой', () => {
  it('есть Web Share с файлами — открывается системное окно с PNG', async () => {
    const share = vi.fn(async () => undefined);
    const out = await shareImage(blob(), 'card.png', 'Title', nav({ canShare: () => true, share }));
    expect(out).toBe('shared');
    const arg = (share.mock.calls[0] as unknown as [ShareData])[0];
    expect(arg.files![0]!.name).toBe('card.png');
    expect(arg.files![0]!.type).toBe('image/png');
  });

  it('пользователь закрыл окно — «отменено», без скачивания', async () => {
    const share = vi.fn(async () => {
      throw Object.assign(new Error('x'), { name: 'AbortError' });
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    expect(await shareImage(blob(), 'card.png', 'T', nav({ canShare: () => true, share }))).toBe('cancelled');
    expect(click).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it('Web Share нет — файл скачивается', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    let name = '';
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    expect(await shareImage(blob(), 'card.png', 'T', nav({}))).toBe('downloaded');
    expect(name).toBe('card.png');
    click.mockRestore();
  });
});
