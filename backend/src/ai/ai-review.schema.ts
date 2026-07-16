import { z } from 'zod';

export const aiReviewSchema = z
  .object({
    verdict: z
      .enum(['LIKELY_TRUE_POSITIVE', 'LIKELY_FALSE_POSITIVE', 'NEEDS_REVIEW'])
      .describe(
        'Advisory verdict. Use NEEDS_REVIEW when context is insufficient.',
      ),
    confidence: z
      .number()
      .min(0)
      .max(1)
      .describe('Confidence in the assessment (0–1)'),
    explanation: z
      .string()
      .min(1)
      .max(2000)
      .describe('Concise explanation of why this verdict was chosen'),
    suggestedFix: z
      .string()
      .max(2000)
      .optional()
      .describe('Practical suggestion to fix the vulnerability'),
  })
  .strict();
