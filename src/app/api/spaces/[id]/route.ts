import { eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/db";
import { materials, reviewerSets, spaces, studyItems } from "@/db/schema";
import { findSpaceSetsCitingMaterials, pruneUncitedSpaceItems, requireSpace, summarizeSpace } from "@/db/spaces";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import type { DeleteSpaceResponse } from "@/lib/dto";
import { sanitizeMaterialTitle } from "@/lib/ingestion/validate-file";
import { idSchema, updateSpaceSchema } from "@/lib/validation";

export const runtime = "nodejs";
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const id = idSchema.parse((await params).id);
    const input = updateSpaceSchema.parse(await readJson(request));
    const title = input.title === undefined ? undefined : sanitizeMaterialTitle(input.title);
    if (title === "") throw new ApiError(400, "INVALID_INPUT", "Provide a space title.");
    const db = getDb();
    const space = db.update(spaces).set({
      title, description: input.description === undefined ? undefined : sanitizeMaterialTitle(input.description),
    }).where(eq(spaces.id, id)).returning().get();
    if (!space) throw new ApiError(404, "SPACE_NOT_FOUND", "This space could not be found.");
    return Response.json(summarizeSpace(db, space));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const id = idSchema.parse((await params).id);
    const response = getDb().transaction((tx): DeleteSpaceResponse => {
      requireSpace(tx, id);
      const filter = eq(materials.spaceId, id);
      const members = tx.select({ id: materials.id }).from(materials).where(filter);
      const deletedMaterialIds = members.all().map((member) => member.id).sort();
      const setFilter = or(eq(reviewerSets.spaceId, id), inArray(reviewerSets.materialId, members));
      const directlyDeleted = tx.select({ id: reviewerSets.id }).from(reviewerSets)
        .where(setFilter)
        .all().map((set) => set.id);
      const cascadeItems = tx.select({ id: studyItems.id }).from(studyItems)
        .innerJoin(reviewerSets, eq(reviewerSets.id, studyItems.reviewerSetId)).where(setFilter).all();
      const affected = findSpaceSetsCitingMaterials(tx, filter);
      tx.delete(spaces).where(eq(spaces.id, id)).run();
      const pruned = pruneUncitedSpaceItems(tx, affected);
      const deletedReviewerSetIds = [...directlyDeleted, ...pruned.deletedReviewerSetIds].sort();
      const deletedStudyItemIds = [...cascadeItems.map((item) => item.id), ...pruned.deletedStudyItemIds].sort();
      return { deleted: true, deletedMaterialIds, deletedReviewerSetIds, deletedStudyItemIds };
    }, { behavior: "immediate" });
    return Response.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}
