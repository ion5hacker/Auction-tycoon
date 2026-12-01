/** Округление суммы к шагу (шаг ставки зала, шаг торга в валюте, тысячи иен): вниз, вверх и к ближайшему. */
export const roundDown = (v: number, step: number): number => Math.floor(v / step) * step;
export const roundUp = (v: number, step: number): number => Math.ceil(v / step) * step;
export const roundTo = (v: number, step: number): number => Math.round(v / step) * step;
