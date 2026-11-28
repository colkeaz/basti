import { randomUUID } from "node:crypto";
import { asc, count, desc, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { materials, spaces } from "@/db/schema";
import { summarizeSpace } from "@/db/spaces";
import { ApiError, errorResponse, readJson, readQuery } from "@/lib/api-error";
import type { SpacesResponse } from "@/lib/dto";
import { sanitizeMaterialTitle } from "@/lib/ingestion/validate-file";
import { createSpaceSchema, spacesQuerySchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { q, limit = 20, offset = 0 } = spacesQuerySchema.parse(readQuery(request));
    const db = getDb();
    const filter = q ? sql`instr(lower(${spaces.title}), lower(${q})) > 0
      OR instr(lower(${spaces.description}), lower(${q})) > 0` : undefined;
    const page = db.select().from(spaces).where(filter).orderBy(desc(spaces.createdAt), asc(spaces.id))
      .limit(limit).offset(offset).all();
    const response: SpacesResponse = {
      spaces: page.map((space) => summarizeSpace(db, space)),
      totalCount: db.select({ value: count() }).from(spaces).where(filter).get()!.value,
      unfiledMaterialCount: db.select({ value: count() }).from(materials).where(isNull(materials.spaceId)).get()!.value,
    };
    return Response.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const input = createSpaceSchema.parse(await readJson(request));
    const title = sanitizeMaterialTitle(input.title);
    if (!title) throw new ApiError(400, "INVALID_INPUT", "Provide a space title.");
    const db = getDb();
    const space = db.insert(spaces).values({
      id: randomUUID(), title, description: sanitizeMaterialTitle(input.description), createdAt: new Date().toISOString(),
    }).returning().get();
    return Response.json(summarizeSpace(db, space), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
