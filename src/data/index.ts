import balanceRaw from './balance.json';
import { balanceSchema } from '../schemas/balance';

/** Данные парсятся через zod при загрузке: битый JSON падает сразу и виден в тестах. */
export const balance = balanceSchema.parse(balanceRaw);
