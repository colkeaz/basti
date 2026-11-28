import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { materials, reviewerSets } from "@/db/schema";
import { ApiError, errorResponse } from "@/lib/api-error";
import type { DeleteMaterialResponse } from "@/lib/dto";
import { idSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = idSchema.parse((await params).id);
    const response = getDb().transaction((tx): DeleteMaterialResponse => {
      const sets = tx.select({ id: reviewerSets.id }).from(reviewerSets)
        .where(eq(reviewerSets.materialId, id)).orderBy(asc(reviewerSets.id)).all();
      const result = tx.delete(materials).where(eq(materials.id, id)).run();
      if (!result.changes) throw new ApiError(404, "MATERIAL_NOT_FOUND", "This material could not be found.");
      return { deleted: true, deletedReviewerSetIds: sets.map((set) => set.id) };
    }, { behavior: "immediate" });
    return Response.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}
