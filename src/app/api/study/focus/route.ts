import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { errorResponse, readQuery } from "@/lib/api-error";
import { idSchema } from "@/lib/validation";

export const runtime = "nodejs";

export function GET(request: Request) {
  try {
    const { spaceId, materialId } = z.object({ spaceId: idSchema.optional(), materialId: idSchema.optional() }).parse(readQuery(request));
    const scope = materialId ? sql`m.id = ${materialId}` : spaceId ? sql`m.space_id = ${spaceId}` : sql`m.space_id IS NULL`;
    const cutoff = new Date(Date.now() - 14 * 86400_000).toISOString();
    const result = getDb().get<{ topic: string; misses: number }>(sql`
      WITH misses AS (
        SELECT p.id AS attempt, i.id AS item FROM practice_attempt p
        JOIN study_item i ON i.id = p.study_item_id WHERE p.rating <= 2 AND p.created_at >= ${cutoff}
        UNION ALL
        SELECT b.id, json_extract(g.value, '$.studyItemId') FROM blurt_attempt b,
          json_each(b.gap_report_json, '$.missed') g WHERE b.created_at >= ${cutoff}
      )
      SELECT COALESCE(NULLIF(c.section_heading, ''), m.title) AS topic, COUNT(DISTINCT misses.attempt) AS misses
      FROM misses JOIN item_citation ic ON ic.study_item_id = misses.item
      JOIN source_chunk c ON c.id = ic.source_chunk_id JOIN material m ON m.id = c.material_id
      WHERE ${scope} GROUP BY m.id, topic HAVING COUNT(DISTINCT misses.attempt) >= 2
      ORDER BY misses DESC, topic ASC LIMIT 1`);
    return Response.json(result ?? null);
  } catch (error) {
    return errorResponse(error);
  }
}
