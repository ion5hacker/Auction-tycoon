import auctionsRaw from './auctions.json';
import balanceRaw from './balance.json';
import carsRaw from './cars.json';
import countriesRaw from './countries.json';
import dealersRaw from './dealers.json';
import makersRaw from './makers.json';
import remarksRaw from './remarks.json';
import staffRaw from './staff.json';
import traitsRaw from './traits.json';
import { auctionsSchema } from '../schemas/auctions';
import { balanceSchema } from '../schemas/balance';
import { carsSchema } from '../schemas/cars';
import { countriesSchema } from '../schemas/countries';
import { dealersSchema } from '../schemas/dealers';
import { makersSchema } from '../schemas/makers';
import { remarksSchema } from '../schemas/remarks';
import { staffSchema, traitsSchema } from '../schemas/staff';

/** Данные парсятся через zod при загрузке: битый JSON падает сразу и виден в тестах. */
export const balance = balanceSchema.parse(balanceRaw);
export const makers = makersSchema.parse(makersRaw);
export const cars = carsSchema.parse(carsRaw);
export const auctions = auctionsSchema.parse(auctionsRaw);
export const countries = countriesSchema.parse(countriesRaw);
export const dealers = dealersSchema.parse(dealersRaw);
export const remarks = remarksSchema.parse(remarksRaw);
export const staffRoles = staffSchema.parse(staffRaw);
export const traits = traitsSchema.parse(traitsRaw);

const byId = <T extends { id: string }>(list: readonly T[]) => new Map(list.map((x) => [x.id, x] as const));
export const makerById = byId(makers);
export const carById = byId(cars);
export const auctionById = byId(auctions);
export const countryById = byId(countries);
export const dealerById = byId(dealers);
export const staffRoleById = byId(staffRoles);
export const traitById = byId(traits);
export const remarkById = byId(remarks);
