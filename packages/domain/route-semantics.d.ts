import type { CountryData } from './dataset-model.js';

export {
  digitalNomadVisaRoute,
  hasDigitalNomadVisa,
  hasRecordedNomadRoute,
  nomadRouteAvailability,
} from './nomad-route.js';
export type { RouteAvailability } from './nomad-route.js';

export function digitalNomadCitizenshipStatus(data: CountryData): string;
export function digitalNomadCitizenshipRoute(data: CountryData): Record<string, any> | null;
export function digitalNomadCitizenshipCategory(data: CountryData): string;
