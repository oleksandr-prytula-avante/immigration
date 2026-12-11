import type { CountryData, TransitionReview } from './dataset-model.js';

export function citizenshipReviewIssues(
  data: CountryData,
  route?: Record<string, any> | null,
): string[];

export function nomadCitizenshipReview(data: CountryData): TransitionReview;
