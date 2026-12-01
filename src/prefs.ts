/**
 * Настройки устройства в localStorage (тема, язык, звук, закрытые подсказки) — не часть сейва.
 * Хранилище может быть недоступно (приватный режим, запрет данных сайта): чтение даёт null, запись молча
 * пропускается, и выбор живёт до перезагрузки.
 */
export function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // хранилища нет: выбор живёт до перезагрузки
  }
}
