import { detectOllama } from "@/lib/generator/ask";
export const runtime = "nodejs";
export async function GET() {
  try {
    const { model } = await detectOllama(AbortSignal.timeout(1500));
    return Response.json({ ready: true, model });
  } catch {
    return Response.json({ ready: false });
  }
}
