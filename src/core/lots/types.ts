/** Подвох в лоте (мошенничество): скрученный пробег, восстановленный кузов, утопленник. */
export type Fraud = 'rolled_back_odometer' | 'rebuilt_body' | 'flood';

export interface Defect {
  /** Код с аукционного листа: A1–A3 царапины, U1–U3 вмятины, W1–W3 покраска, C1–C3 коррозия, X замена. */
  code: string;
  /** Зона схемы кузова (id из balance.lots.defects.zones). */
  zone: string;
}

export interface Lot {
  /** `${hallId}-${day}-${number}`. Стабилен для одного (мир, зал, день). */
  id: string;
  hallId: string;
  day: number;
  /** Порядковый номер лота в потоке зала, с 1. */
  number: number;
  modelId: string;
  year: number;
  mileageKm: number;
  /** Заявленная оценка (S, 6, 5, 4.5, 4, 3.5, 3, 2, R) и оценка салона (A–E). */
  grade: string;
  interiorGrade: string;
  /** Дефекты, нанесённые на схему кузова. */
  defects: Defect[];
  /** Сколько секунд лот идёт без ставок. */
  seconds: number;
  startPrice: number;
  /** Скрытый резерв продавца; null — резерва нет. UI его не показывает. */
  reserve: number | null;
  /** Реальная рыночная цена с учётом скрытого состояния. */
  marketPrice: number;
  /** Истинное состояние: оценка отражает его не всегда. */
  hidden: { trueGrade: string; hiddenDefects: Defect[]; fraud: Fraud | null };
  /** Замечания инспектора (id из remarks.json); без переводчика игрок видит их по-японски. */
  remarks: string[];
}
