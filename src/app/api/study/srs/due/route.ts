import { getDueItems } from "@/db/study";
import { errorResponse, readQuery } from "@/lib/api-error";
import { dueQuerySchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const query = dueQuerySchema.parse(readQuery(request));
    return Response.json(getDueItems(new Date(), query.limit ?? 20, query.offset ?? 0, query.setId));
  } catch (error) {
    return errorResponse(error);
  }
}
