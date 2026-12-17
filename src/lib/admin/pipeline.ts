import type { EnquiryStatus, ProjectStatus } from "@prisma/client";

export const PIPELINE = ["LEAD", "QUOTED", "DEPOSIT_PAID", "IN_PROGRESS", "REVISIONS", "DELIVERED", "PAID"] as const;
export type PipelineColumn = (typeof PIPELINE)[number];

export const PIPELINE_LABEL: Record<PipelineColumn, string> = {
  LEAD: "Lead",
  QUOTED: "Quoted",
  DEPOSIT_PAID: "Deposit paid",
  IN_PROGRESS: "In progress",
  REVISIONS: "Revisions",
  DELIVERED: "Delivered",
  PAID: "Paid",
};

/** Where an enquiry that has no project yet sits. Closed ones leave the board. */
export function enquiryColumn(status: EnquiryStatus, hasSentOrAcceptedQuote: boolean): PipelineColumn | null {
  if (status === "CLOSED") return null;
  if (status === "QUOTED" || hasSentOrAcceptedQuote) return "QUOTED";
  return "LEAD"; // NEW, CONTACTED, or CONVERTED without a quote (client approved directly)
}

/** Where a project sits. An accepted quote still waiting on its deposit stays in "Quoted". */
export function projectColumn(status: ProjectStatus): PipelineColumn | null {
  switch (status) {
    case "AWAITING_DEPOSIT": return "QUOTED";
    case "CANCELLED": return null;
    default: return status;
  }
}

/** Moving a project card: the column → the project status to save. Projects can't go back to "Lead". */
export function statusForColumn(col: PipelineColumn): ProjectStatus | null {
  if (col === "LEAD") return null;
  if (col === "QUOTED") return "AWAITING_DEPOSIT";
  return col;
}
