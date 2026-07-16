import { z } from 'zod';

export const aiReviewSchema = z.object({
  explanation: z.string().describe('Brief explanation of the vulnerability and its impact'),
  suggestion: z.string().describe('Concrete suggestion to fix the vulnerability'),
  adjustedSeverity: z
    .enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'])
    .describe('AI-adjusted severity based on context analysis'),
  confidence: z.number().min(0).max(1).describe('Confidence in the assessment (0-1)'),
  isFalsePositive: z.boolean().describe('Whether this is likely a false positive'),
});

export type AiReviewResponse = z.infer<typeof aiReviewSchema>;
