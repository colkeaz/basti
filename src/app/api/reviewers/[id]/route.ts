import { getReviewer, hideQuizAnswers } from "@/db/study";
import { errorResponse, readQuery } from "@/lib/api-error";
import { idSchema, reviewerQuerySchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = idSchema.parse((await params).id);
    const query = reviewerQuerySchema.parse(readQuery(request));
    return Response.json(hideQuizAnswers(getReviewer(id, query.limit, query.offset)));
  } catch (error) {
    return errorResponse(error);
  }
}
