import { useState } from 'preact/hooks';
import { readPref, writePref } from '../prefs';

/** A hint the player can close for good on this device: `[hidden, dismiss]`. */
export function useDismissed(key: string): [boolean, () => void] {
  const [hidden, setHidden] = useState(() => readPref(key) === 'dismissed');
  const dismiss = () => {
    writePref(key, 'dismissed');
    setHidden(true);
  };
  return [hidden, dismiss];
}
