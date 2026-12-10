export interface ApiErrorDetail {
  field: string;
  message: string;
}

export function apiError(
  error: string,
  details: ApiErrorDetail[] = [],
): { error: string; details: ApiErrorDetail[] } {
  return { error, details };
}
