import type { ZodType } from 'zod';
import { auctionsSchema } from './auctions';
import { balanceSchema } from './balance';
import { banksSchema } from './banks';
import { currenciesSchema } from './currencies';
import { carsSchema } from './cars';
import { countriesSchema } from './countries';
import { dealersSchema } from './dealers';
import { carriersSchema, portsSchema } from './logistics';
import { makersSchema } from './makers';
import { furnitureListSchema, officesSchema } from './offices';
import { perksSchema } from './perks';
import { eventsSchema } from './events';
import { questsSchema } from './quests';
import { rivalsSchema } from './rivals';
import { achievementsSchema } from './achievements';
import { tutorialSchema } from './tutorial';
import { warehousesSchema } from './warehouses';
import { branchesSchema } from './branches';
import { ranksSchema } from './ranks';
import { remarksSchema } from './remarks';
import { staffSchema, traitsSchema } from './staff';

/** Реестр: имя файла в src/data → схема. Тест проверяет, что все файлы валидны. */
import { charactersSchema, storySchema } from './story';
import { helpSchema } from './help';
import { tipsSchema } from './tips';
import { contractTemplatesSchema } from './contracts';
export const dataSchemas: Record<string, ZodType> = {
  'balance.json': balanceSchema,
  'makers.json': makersSchema,
  'cars.json': carsSchema,
  'currencies.json': currenciesSchema,
  'banks.json': banksSchema,
  'ports.json': portsSchema,
  'carriers.json': carriersSchema,
  'auctions.json': auctionsSchema,
  'countries.json': countriesSchema,
  'dealers.json': dealersSchema,
  'offices.json': officesSchema,
  'furniture.json': furnitureListSchema,
  'perks.json': perksSchema,
  'ranks.json': ranksSchema,
  'branches.json': branchesSchema,
  'warehouses.json': warehousesSchema,
  'tutorial.json': tutorialSchema,
  'characters.json': charactersSchema,
  'story.json': storySchema,
  'help.json': helpSchema,
  'tips.json': tipsSchema,
  'contracts.json': contractTemplatesSchema,
  'rivals.json': rivalsSchema,
  'achievements.json': achievementsSchema,
  'quests.json': questsSchema,
  'events.json': eventsSchema,
  'remarks.json': remarksSchema,
  'staff.json': staffSchema,
  'traits.json': traitsSchema,
};

export * from './common';
export * from './balance';
export * from './makers';
export * from './cars';
export * from './auctions';
export * from './countries';
export * from './dealers';
export * from './staff';
export * from './remarks';
export * from './offices';
export * from './perks';
export * from './banks';
export * from './logistics';
export * from './currencies';
