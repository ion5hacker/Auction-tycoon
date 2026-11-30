import { balance, carById } from '../../data';
import type { Car } from '../logistics/types';
import type { Order } from '../sales/types';
import { dealerById } from '../../data';

const order = (): readonly string[] => balance.lots.gradeOrder;

/** Оценка `grade` не хуже `min` (в gradeOrder лучшие — левее). Неизвестная оценка не подходит. */
export function gradeAtLeast(grade: string, min: string): boolean {
  const gi = order().indexOf(grade);
  const mi = order().indexOf(min);
  return gi >= 0 && mi >= 0 && gi <= mi;
}

/** Подходит ли машина под описание заказа так, как её видно игроку и дилеру: страна, класс, оценка из листа. */
export function matchesOrder(car: Car, o: Order): boolean {
  const dealer = dealerById.get(o.dealerId);
  if (!dealer || car.status !== 'arrived' || car.shipment?.countryId !== dealer.countryId) return false;
  return carById.get(car.lot.modelId)?.class === o.carClass && gradeAtLeast(car.lot.grade, o.minGrade);
}

/** «Привёз не то»: по листу подходит, но истинная оценка ниже заказанной. */
export const isWrongCar = (car: Car, o: Order): boolean => !gradeAtLeast(car.lot.hidden.trueGrade, o.minGrade);

/** Сколько дилер платит: цена заказа, уменьшенная на повреждения при перевозке. */
export const orderPayout = (car: Car, o: Order): number => Math.round(o.price * (1 - car.damage));
