/** Plain words for an expense's status, used on chips, tabs and the status sheet. */
export type ExpenseStatus = "unsubmitted" | "submitted" | "reimbursed";
export const STATUS_LABEL: Record<ExpenseStatus, string> = {
  unsubmitted: "Not handed in",
  submitted: "Handed in",
  reimbursed: "Paid back",
};
