import { z } from "zod";

export interface ValidationDetail {
  field: string;
  message: string;
}

export function validationDetails(
  error: z.ZodError,
  rootField = "body",
): ValidationDetail[] {
  return error.issues.flatMap((issue) => {
    const parentField = issue.path.map(String).join(".");
    if (issue.code === "unrecognized_keys") {
      return issue.keys.map((key) => ({
        field: parentField ? `${parentField}.${key}` : key,
        message: "Unrecognized field.",
      }));
    }

    return [
      {
        field: parentField || rootField,
        message: issue.message,
      },
    ];
  });
}
