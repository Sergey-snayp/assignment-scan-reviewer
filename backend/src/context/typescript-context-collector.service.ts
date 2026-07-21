import { Injectable, Logger } from '@nestjs/common';
import { resolve, relative, sep, isAbsolute } from 'node:path';
import {
  Project,
  SyntaxKind,
  SourceFile,
  Node,
  ts,
} from 'ts-morph';
import { CodeContext } from './context.types';
import { normalizeRelativePath } from '../common/path.util';

const SUPPORTED_EXT = /\.(ts|tsx|js|jsx)$/;
const MAX_CODE_LENGTH = 8000;
const MAX_IMPORTS = 20;
const MAX_IMPORT_LENGTH = 200;
const MAX_CALLS = 30;
const MAX_CALL_LENGTH = 100;
const FALLBACK_LINES = 40;

const FUNCTION_KINDS = [
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.ArrowFunction,
  SyntaxKind.FunctionExpression,
  SyntaxKind.Constructor,
] as const;

const EXCLUDE_DIRS = ['node_modules', 'dist', 'build', 'coverage', '.git'];

@Injectable()
export class TypeScriptContextCollector {
  private readonly logger = new Logger(TypeScriptContextCollector.name);

  collect(repositoryPath: string, filePath: string, line: number): CodeContext {
    try {
      return this.doCollect(repositoryPath, filePath, line);
    } catch {
      this.logger.debug('Context collection failed');
      return this.empty();
    }
  }

  private doCollect(repositoryPath: string, filePath: string, line: number): CodeContext {
    if (!Number.isInteger(line) || line < 1) return this.empty();

    const normalized = normalizeRelativePath(filePath);
    if (!normalized || !SUPPORTED_EXT.test(normalized)) return this.empty();

    if (EXCLUDE_DIRS.includes(normalized.split('/')[0])) return this.empty();

    const absRepo = resolve(repositoryPath);
    const absFile = resolve(absRepo, normalized);
    if (!this.isInsideDirectory(absRepo, absFile)) return this.empty();

    // Every extraction below (container lookup, imports, calls) is single-file and
    // syntactic, so only the target file is parsed. Adding the whole repo would cost
    // O(findings x repo files) and buy nothing.
    const project = new Project({
      compilerOptions: { allowJs: true, noEmit: true },
      skipFileDependencyResolution: true,
    });

    const sourceFile = project.addSourceFileAtPathIfExists(absFile);
    if (!sourceFile) return this.empty();

    const node = this.findNodeAtLine(sourceFile, line);
    const container = node ? this.findContainer(node) : null;

    const code = container
      ? container.getText().slice(0, MAX_CODE_LENGTH)
      : this.fallbackCode(sourceFile, line);

    const symbolName = container ? this.extractSymbolName(container) : undefined;
    const imports = this.extractImports(sourceFile);
    const calls = this.extractCalls(container ?? sourceFile, sourceFile);

    return { symbolName, code, imports, calls };
  }

  private findNodeAtLine(sourceFile: SourceFile, line: number): Node | undefined {
    const lineCount = sourceFile.getEndLineNumber();
    if (line > lineCount) return undefined;

    const pos = sourceFile.compilerNode.getPositionOfLineAndCharacter(line - 1, 0);
    const exact = sourceFile.getDescendantAtPos(pos);
    if (exact) return exact;

    for (const statement of sourceFile.getStatements()) {
      const startLine = statement.getStartLineNumber();
      const endLine = statement.getEndLineNumber();
      if (startLine <= line && line <= endLine) {
        return statement;
      }
    }

    return undefined;
  }

  private findContainer(node: Node): Node | null {
    let current: Node | undefined = node;
    while (current) {
      for (const kind of FUNCTION_KINDS) {
        if (current.getKind() === kind) return current;
      }
      current = current.getParent();
    }
    return null;
  }

  private extractSymbolName(container: Node): string | undefined {
    const kind = container.getKind();

    if (kind === SyntaxKind.FunctionDeclaration) {
      return (container as Node & { getName(): string | undefined }).getName?.() || undefined;
    }

    if (kind === SyntaxKind.MethodDeclaration) {
      return (container as Node & { getName(): string }).getName?.();
    }

    if (kind === SyntaxKind.Constructor) {
      return 'constructor';
    }

    if (kind === SyntaxKind.ArrowFunction || kind === SyntaxKind.FunctionExpression) {
      const parent = container.getParent();
      if (!parent) return undefined;

      if (parent.getKind() === SyntaxKind.VariableDeclaration) {
        return (parent as Node & { getName(): string }).getName?.();
      }
      if (parent.getKind() === SyntaxKind.PropertyDeclaration ||
          parent.getKind() === SyntaxKind.PropertyAssignment) {
        return (parent as Node & { getName(): string }).getName?.();
      }
    }

    return undefined;
  }

  private fallbackCode(sourceFile: SourceFile, line: number): string {
    const text = sourceFile.getFullText();
    const lines = text.split('\n');
    const start = Math.max(0, line - 1 - Math.floor(FALLBACK_LINES / 2));
    const end = Math.min(lines.length, start + FALLBACK_LINES);
    return lines.slice(start, end).join('\n').slice(0, MAX_CODE_LENGTH);
  }

  private extractImports(sourceFile: SourceFile): string[] {
    return sourceFile
      .getImportDeclarations()
      .slice(0, MAX_IMPORTS)
      .map((d) => d.getText().slice(0, MAX_IMPORT_LENGTH));
  }

  private extractCalls(scope: Node, sourceFile: SourceFile): string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    const callExpressions = scope === sourceFile
      ? sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)
      : scope.getDescendantsOfKind(SyntaxKind.CallExpression);

    for (const call of callExpressions) {
      if (result.length >= MAX_CALLS) break;

      const expr = call.getExpression();
      const name = expr.getText().slice(0, MAX_CALL_LENGTH);

      if (name && !seen.has(name)) {
        seen.add(name);
        result.push(name);
      }
    }

    return result;
  }

  private isInsideDirectory(base: string, target: string): boolean {
    const rel = relative(base, target);
    if (!rel || isAbsolute(rel)) return false;
    if (rel === '..' || rel.startsWith(`..${sep}`)) return false;
    return true;
  }

  private empty(): CodeContext {
    return { code: '', imports: [], calls: [] };
  }
}
