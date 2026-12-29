/** What an entry on an Execution site says of it: "Paint · 45%". Nothing on a Design project. */
export const siteWorkText = (e: { workType: string | null; progressPct: number | null }) => (e.workType ? `${e.workType} · ${e.progressPct}%` : null);

/** "3 comments". */
export const commentCount = (n: number) => `${n} comment${n === 1 ? "" : "s"}`;
