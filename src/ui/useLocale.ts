import { useEffect, useState } from 'preact/hooks';
import { currentLocale, onLocaleChange, type Locale } from '../i18n';

/** Current language; the component re-renders when it changes. */
export function useLocale(): Locale {
  const [l, setL] = useState(currentLocale);
  useEffect(() => {
    setL(currentLocale()); // the language may have changed between render and subscribing
    return onLocaleChange(setL);
  }, []);
  return l;
}
