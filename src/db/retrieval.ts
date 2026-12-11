import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { interleaveChunksByMaterial } from "@/lib/generator";
import type { SourceChunk } from "@/lib/generator/types";

export function retrieveChunks(ids: string[], focus: string, section: string, overview: boolean) {
  const terms = [...new Set(focus.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].slice(0, 20);
  if (focus && !terms.length) return [];
  const query = terms.map((term) => '"' + term + '"').join(" OR ");
  const db = getDb();
  const columns = sql`c.id, material_id AS materialId, chunk_index AS chunkIndex,
    page_or_slide AS pageOrSlide, c.section_heading AS sectionHeading,
    char_start AS charStart, char_end AS charEnd, c.content`;
  const scope = sql`c.material_id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
    ${section ? sql`AND (c.section_heading = ${section} COLLATE NOCASE OR CAST(c.page_or_slide AS TEXT) = ${section})` : sql``}`;
  if (query) return db.all<SourceChunk>(sql`SELECT ${columns} FROM source_chunk_fts
    JOIN source_chunk c ON c.rowid = source_chunk_fts.rowid
    WHERE source_chunk_fts MATCH ${query} AND ${scope}
    ORDER BY bm25(source_chunk_fts, 4.0, 1.0), c.id LIMIT 80`);
  const rows = db.all<SourceChunk>(sql`SELECT ${columns} FROM source_chunk c WHERE ${scope}
    ORDER BY c.material_id, c.chunk_index`);
  if (!overview) return interleaveChunksByMaterial(rows);
  const groups = Map.groupBy(rows, (row) => row.materialId);
  const spread = [...groups.values()].flatMap((group) => {
    const sampleSize = Math.min(group.length, 12);
    return Array.from({ length: sampleSize }, (_, i) =>
      group[Math.round(i * (group.length - 1) / Math.max(1, sampleSize - 1))]);
  });
  return interleaveChunksByMaterial(spread).slice(0, 12);
}
