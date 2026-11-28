import type { ReviewerSetDetail } from "./dto";

const csvCell = (value: string) => {
  const safe = /^[\s\uFEFF]*[=+@-]/u.test(value) || /^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
};

export function exportAnkiCsv(detail: ReviewerSetDetail): string {
  const rows = detail.items.map((item) => [
    item.prompt,
    item.answer,
    item.citations.map(({ locationLabel, quoteExcerpt }) => locationLabel + " — " + quoteExcerpt).join("\n"),
  ].map(csvCell).join(","));
  return ["#separator:Comma", "#html:false", "#columns:Front,Back,Source", ...rows].join("\r\n") + "\r\n";
}

export function exportReviewerJson(detail: ReviewerSetDetail): string {
  return JSON.stringify({ schemaVersion: 1, ...detail }, null, 2);
}
