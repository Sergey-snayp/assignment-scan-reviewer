export interface AiReviewResult {
  explanation: string;
  suggestion: string;
  adjustedSeverity: string;
  confidence: number;
  isFalsePositive: boolean;
}
