import { Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import { aiReviewSchema, AiReviewResponse } from './ai-review.schema';
import { NormalizedFinding } from '../findings/finding.types';
import { CodeContext } from '../context/context.types';

@Injectable()
export class AiReviewService {
  private readonly openai: OpenAI;
  private readonly model: string;
  private readonly logger = new Logger(AiReviewService.name);

  constructor() {
    this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  }

  async review(
    finding: NormalizedFinding,
    context: CodeContext,
  ): Promise<AiReviewResponse> {
    const completion = await this.openai.beta.chat.completions.parse({
      model: this.model,
      messages: [
        {
          role: 'system',
          content:
            'You are a security expert reviewing code findings from static analysis. ' +
            'Analyze the finding in context and provide an advisory verdict. ' +
            'You must not claim a vulnerability is conclusively confirmed — ' +
            'use LIKELY_TRUE_POSITIVE, LIKELY_FALSE_POSITIVE, or NEEDS_REVIEW.',
        },
        {
          role: 'user',
          content: this.buildPrompt(finding, context),
        },
      ],
      response_format: zodResponseFormat(aiReviewSchema, 'finding_review'),
    });

    const parsed = completion.choices[0].message.parsed;
    if (!parsed) throw new Error('AI returned no structured response');
    return parsed;
  }

  private buildPrompt(finding: NormalizedFinding, context: CodeContext): string {
    const parts = [
      `Rule: ${finding.ruleId ?? 'N/A'}`,
      `Severity: ${finding.severity}`,
      `Title: ${finding.title}`,
      `Description: ${finding.description}`,
      `File: ${finding.filePath ?? 'N/A'}:${finding.startLine ?? '?'}-${finding.endLine ?? '?'}`,
      '',
      'Code context:',
      context.code,
    ];

    if (context.symbolName) {
      parts.push('', `Enclosing symbol: ${context.symbolName}`);
    }
    if (context.imports.length > 0) {
      parts.push('', 'Imports:', ...context.imports);
    }
    if (context.calls.length > 0) {
      parts.push('', 'Calls in scope:', ...context.calls);
    }

    return parts.join('\n');
  }
}
