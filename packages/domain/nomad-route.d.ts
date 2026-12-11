import type { CountryData } from './dataset-model.js';

export type RouteAvailability = 'current' | 'pending' | 'not_available' | 'unconfirmed';

export function recordedRouteAvailability(
  data: CountryData | null | undefined,
  route: Record<string, any> | null | undefined,
): RouteAvailability;

export function digitalNomadVisaRoute(data: CountryData): Record<string, any> | null;
export function nomadRouteAvailability(data: CountryData): RouteAvailability;
export function hasDigitalNomadVisa(data: CountryData): boolean;
export function hasRecordedNomadRoute(data: CountryData): boolean;
