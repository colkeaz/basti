import { StudyStudioShell } from "@/components/study-studio-shell";

export default async function StudySessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <StudyStudioShell sessionId={sessionId} />;
}
