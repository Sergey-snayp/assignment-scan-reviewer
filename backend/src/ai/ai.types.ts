export type AiVerdict = 'LIKELY_TRUE_POSITIVE' | 'LIKELY_FALSE_POSITIVE' | 'NEEDS_REVIEW';

export interface AiReview {
  verdict: AiVerdict;
  confidence: number;
  explanation: string;
  suggestedFix?: string;
}
