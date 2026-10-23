import ts from "typescript";

// Return module specifiers in source order. The compiler parses the syntax
// without needing to resolve packages or run the code.
export function analyzeImports(filePath: string, contents: string): string[] {
  const scriptKind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX
    : filePath.endsWith(".jsx") ? ts.ScriptKind.JSX
    : /\.(?:js|mjs|cjs)$/i.test(filePath) ? ts.ScriptKind.JS
    : ts.ScriptKind.TS;
  const source = ts.createSourceFile(filePath, contents, ts.ScriptTarget.Latest, true, scriptKind);
  const imports = new Set<string>();

  function visit(node: ts.Node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      imports.add(node.moduleSpecifier.text);
    } else if (ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference) &&
        node.moduleReference.expression && ts.isStringLiteralLike(node.moduleReference.expression)) {
      imports.add(node.moduleReference.expression.text);
    } else if (ts.isCallExpression(node) && node.arguments.length === 1 &&
        ts.isStringLiteralLike(node.arguments[0]) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      imports.add(node.arguments[0].text);
    }

    ts.forEachChild(node, visit);
  }

  visit(source);
  return [...imports];
}
