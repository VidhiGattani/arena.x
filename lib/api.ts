import { z } from "zod";
export const idSchema = z.string().regex(/^[1-9]\d*$/).transform(Number)
  .refine(n => Number.isSafeInteger(n) && n <= 2147483647);
export function errorResponse(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}
export async function api(action: () => Promise<Response>): Promise<Response> {
  try { return await action(); }
  catch { return errorResponse(503, "SERVICE_UNAVAILABLE", "The service is temporarily unavailable."); }
}
