import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { Project, SyntaxKind } from 'ts-morph';
import { CodeContext } from './context.types';
import { safeJoin } from '../common/path.util';

@Injectable()
export class TypescriptContextCollectorService {
  private readonly logger = new Logger(TypescriptContextCollectorService.name);

  collectContext(
    repoPath: string,
    filePath: string,
    startLine: number,
    endLine: number,
  ): CodeContext | null {
    let fullPath: string;
    try {
      fullPath = safeJoin(repoPath, filePath);
    } catch {
      return null;
    }

    if (!existsSync(fullPath)) return null;

    const content = readFileSync(fullPath, 'utf-8');
    const lines = content.split('\n');
    const contextStart = Math.max(0, startLine - 11);
    const contextEnd = Math.min(lines.length, endLine + 10);
    const snippet = lines.slice(contextStart, contextEnd).join('\n');

    if (!/\.[tj]sx?$/.test(filePath)) {
      return { snippet };
    }

    try {
      return this.collectTsContext(fullPath, snippet, startLine);
    } catch (err) {
      this.logger.debug(`ts-morph context collection failed: ${err}`);
      return { snippet };
    }
  }

  private collectTsContext(
    fullPath: string,
    snippet: string,
    startLine: number,
  ): CodeContext {
    const project = new Project({ compilerOptions: { allowJs: true } });
    const sourceFile = project.addSourceFileAtPath(fullPath);

    const pos = sourceFile.compilerNode.getPositionOfLineAndCharacter(
      startLine - 1,
      0,
    );
    const node = sourceFile.getDescendantAtPos(pos);

    if (!node) return { snippet };

    const fn =
      node.getFirstAncestorByKind(SyntaxKind.FunctionDeclaration) ??
      node.getFirstAncestorByKind(SyntaxKind.MethodDeclaration) ??
      node.getFirstAncestorByKind(SyntaxKind.ArrowFunction);

    const cls = node.getFirstAncestorByKind(SyntaxKind.ClassDeclaration);

    return {
      snippet,
      enclosingFunction: fn?.getText()?.substring(0, 2000),
      enclosingClassName: cls?.getName(),
    };
  }
}
