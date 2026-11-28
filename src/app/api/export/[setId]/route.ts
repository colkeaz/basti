import { getReviewer } from "@/db/study";
import { errorResponse, readQuery } from "@/lib/api-error";
import { exportAnkiCsv, exportReviewerJson } from "@/lib/export";
import { exportQuerySchema, idSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ setId: string }> }) {
  try {
    const id = idSchema.parse((await params).setId);
    const { format } = exportQuerySchema.parse(readQuery(request));
    const detail = getReviewer(id);
    const csv = format === "anki_csv";
    return new Response(csv ? exportAnkiCsv(detail) : exportReviewerJson(detail), {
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
