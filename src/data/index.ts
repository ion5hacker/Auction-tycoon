import auctionsRaw from './auctions.json';
import balanceRaw from './balance.json';
import carsRaw from './cars.json';
import countriesRaw from './countries.json';
import dealersRaw from './dealers.json';
import makersRaw from './makers.json';
import { auctionsSchema } from '../schemas/auctions';
import { balanceSchema } from '../schemas/balance';
import { carsSchema } from '../schemas/cars';
import { countriesSchema } from '../schemas/countries';
import { dealersSchema } from '../schemas/dealers';
import { makersSchema } from '../schemas/makers';

/** Данные парсятся через zod при загрузке: битый JSON падает сразу и виден в тестах. */
export const balance = balanceSchema.parse(balanceRaw);
export const makers = makersSchema.parse(makersRaw);
export const cars = carsSchema.parse(carsRaw);
export const auctions = auctionsSchema.parse(auctionsRaw);
export const countries = countriesSchema.parse(countriesRaw);
export const dealers = dealersSchema.parse(dealersRaw);

const byId = <T extends { id: string }>(list: readonly T[]) => new Map(list.map((x) => [x.id, x] as const));
export const makerById = byId(makers);
export const carById = byId(cars);
export const auctionById = byId(auctions);
export const countryById = byId(countries);
export const dealerById = byId(dealers);
