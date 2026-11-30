import { z } from "zod";
import { isValidTimeZone } from "@/lib/timezone";

/** IANA time zone name, e.g. "America/Bogota". */
export const timeZoneSchema = z
  .string()
  .trim()
  .max(64)
  .refine(isValidTimeZone, "Zona horaria no válida");
