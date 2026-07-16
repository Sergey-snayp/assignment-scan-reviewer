import { z } from 'zod';

export const aiReviewSchema = z.object({
  verdict: z
    .enum(['LIKELY_TRUE_POSITIVE', 'LIKELY_FALSE_POSITIVE', 'NEEDS_REVIEW'])
    .describe('Advisory verdict — does not claim conclusive confirmation'),
  confidence: z.number().min(0).max(1).describe('Confidence in the assessment (0-1)'),
  explanation: z.string().describe('Brief explanation of the vulnerability and its impact'),
  suggestedFix: z.string().optional().describe('Concrete suggestion to fix the vulnerability'),
});

export type AiReviewResponse = z.infer<typeof aiReviewSchema>;
