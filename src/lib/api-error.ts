// The src/lib folder contains shared API helpers for response and error handling.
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
