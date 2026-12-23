export const PROCESSING_STATUS = {
  PENDING: "PENDING",
  PROCESSED: "PROCESSED",
} as const;

export type ProcessingStatus =
  (typeof PROCESSING_STATUS)[keyof typeof PROCESSING_STATUS];
