// The src/lib folder contains shared helpers that translate validation failures into API details.
import { z } from "zod";
import type { ApiErrorDetail } from "./api-error";

export function validationDetails(
  error: z.ZodError,
  rootField = "body",
): ApiErrorDetail[] {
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
