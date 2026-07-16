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
            'Analyze the finding in context and assess whether it is a real vulnerability, ' +
            'its actual severity, and how to fix it.',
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
      `Rule: ${finding.ruleId}`,
      `Severity: ${finding.severity}`,
      `Title: ${finding.title}`,
      `Description: ${finding.description}`,
      `File: ${finding.filePath}:${finding.startLine}-${finding.endLine}`,
      '',
      'Code context:',
      context.snippet,
    ];

    if (context.enclosingFunction) {
      parts.push('', 'Enclosing function:', context.enclosingFunction);
    }
    if (context.enclosingClassName) {
      parts.push('', `Class: ${context.enclosingClassName}`);
    }

    return parts.join('\n');
  }
}
