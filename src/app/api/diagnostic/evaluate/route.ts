import { randomUUID } from "node:crypto";
import { getDb } from "@/db";
import { diagnosticResults, studyProfiles } from "@/db/schema";
import { errorResponse, readJson } from "@/lib/api-error";
import { evaluateDiagnostic } from "@/lib/diagnostic";
import { diagnosticSchema } from "@/lib/validation";

export const runtime = "nodejs";
const localProfile = "local";

export async function POST(request: Request) {
  try {
    const input = diagnosticSchema.parse(await readJson(request));
    const result = evaluateDiagnostic(input);
    const now = new Date().toISOString();
    getDb().transaction((tx) => {
      tx.insert(studyProfiles).values({ id: localProfile, createdAt: now }).onConflictDoNothing().run();
      tx.insert(diagnosticResults).values({
        id: randomUUID(), profileId: localProfile, input, resultJson: JSON.stringify(result), createdAt: now,
      }).run();
    });
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
