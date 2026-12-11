import { getReviewer, hideQuizAnswers } from "@/db/study";
import { ApiError, errorResponse, readQuery } from "@/lib/api-error";
import { exportAnkiCsv, exportReviewerJson } from "@/lib/export";
import { exportQuerySchema, idSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ setId: string }> }) {
  try {
    const id = idSchema.parse((await params).setId);
    const { format } = exportQuerySchema.parse(readQuery(request));
    const detail = getReviewer(id);
    const csv = format === "anki_csv";
    if (csv && ["study_guide", "quiz"].includes(detail.set.methodType)) throw new ApiError(422, "EXPORT_FORMAT", "Choose JSON for this activity.");
    return new Response(csv ? exportAnkiCsv(detail) : exportReviewerJson(hideQuizAnswers(detail)), {
      headers: {
        "Content-Type": csv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="basti-' + id + (csv ? '.csv"' : '.json"'),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
