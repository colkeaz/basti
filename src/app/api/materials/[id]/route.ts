import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { materials, reviewerSets, studyItems } from "@/db/schema";
import { findSpaceSetsCitingMaterials, pruneUncitedSpaceItems, requireSpace } from "@/db/spaces";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import type { AssignMaterialSpaceResponse, DeleteMaterialResponse } from "@/lib/dto";
import { assignMaterialSpaceSchema, idSchema } from "@/lib/validation";

export const runtime = "nodejs";
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const id = idSchema.parse((await params).id);
    const { spaceId } = assignMaterialSpaceSchema.parse(await readJson(request));
    const response = getDb().transaction((tx): AssignMaterialSpaceResponse => {
      const filter = eq(materials.id, id);
      if (!tx.select({ id: materials.id }).from(materials).where(filter).get()) {
        throw new ApiError(404, "MATERIAL_NOT_FOUND", "This material could not be found.");
      }
      if (spaceId) requireSpace(tx, spaceId);
      tx.update(materials).set({ spaceId }).where(filter).run();
      return { id, spaceId };
    }, { behavior: "immediate" });
    return Response.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const id = idSchema.parse((await params).id);
    const response = getDb().transaction((tx): DeleteMaterialResponse => {
      const setFilter = eq(reviewerSets.materialId, id);
      const sets = tx.select({ id: reviewerSets.id }).from(reviewerSets).where(setFilter).all();
      const cascadeItems = tx.select({ id: studyItems.id }).from(studyItems)
        .innerJoin(reviewerSets, eq(reviewerSets.id, studyItems.reviewerSetId)).where(setFilter).all();
      const filter = eq(materials.id, id);
      const affected = findSpaceSetsCitingMaterials(tx, filter);
      const result = tx.delete(materials).where(filter).run();
      if (!result.changes) throw new ApiError(404, "MATERIAL_NOT_FOUND", "This material could not be found.");
      const pruned = pruneUncitedSpaceItems(tx, affected);
      const deletedReviewerSetIds = [...sets.map((set) => set.id), ...pruned.deletedReviewerSetIds].sort();
      const deletedStudyItemIds = [...cascadeItems.map((item) => item.id), ...pruned.deletedStudyItemIds].sort();
      return { deleted: true, deletedReviewerSetIds, deletedStudyItemIds };
    }, { behavior: "immediate" });
    return Response.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}
