import { Node, Project, SyntaxKind } from "ts-morph";
import type { ModuleSourceFile } from "@/types/moduleRelationships";
import type { FileSourceEvidence } from "@/types/repository";

/** Extracts source clues that cannot be inferred from a Git tree alone. */
export function analyzeFileSourceEvidence(
  sourceFiles: ModuleSourceFile[],
  project: Project,
): Map<string, FileSourceEvidence> {
  const evidence = new Map<string, FileSourceEvidence>();

  for (const file of sourceFiles) {
    const source = project.getSourceFile(`/repository/${file.path}`);
    if (!source) continue;
    const statements = source.getStatements();
    const declarationsOnly =
      statements.length > 0 &&
      statements.every(
        (statement) =>
          Node.isEmptyStatement(statement) ||
          Node.isInterfaceDeclaration(statement) ||
          Node.isTypeAliasDeclaration(statement) ||
          (Node.isImportDeclaration(statement) && statement.isTypeOnly()) ||
          (Node.isExportDeclaration(statement) && statement.isTypeOnly()),
      );
    const hasUseServerDirective = source
      .getDescendantsOfKind(SyntaxKind.StringLiteral)
      .some((literal) => {
        const statement = literal.getParent();
        if (
          !Node.isExpressionStatement(statement) ||
          statement.getExpression() !== literal ||
          literal.getLiteralText() !== "use server"
        )
          return false;
        const parent = statement.getParent();
        return (
          (Node.isSourceFile(parent) || Node.isBlock(parent)) &&
          parent.getStatements()[0] === statement
        );
      });
    const calls = source.getDescendantsOfKind(SyntaxKind.CallExpression);
    evidence.set(file.path, {
      declarationsOnly,
      hasUseServerDirective,
      createsContext: calls.some((call) =>
        /(?:^|\.)createContext$/.test(call.getExpression().getText()),
      ),
      providesContext: source.getText().includes(".Provider"),
    });
  }

  return evidence;
}
