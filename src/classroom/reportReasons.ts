export const reportReasons = {
  incorrect_answer: "Incorrect answer or question",
  misleading_content: "Misleading content",
  inappropriate_content: "Inappropriate content",
  other: "Other concern",
} as const;

export type ReportReason = keyof typeof reportReasons;
