import { Node, type Project, type SourceFile, SyntaxKind, ts } from "ts-morph";
import type { ModuleSourceFile } from "@/types/moduleRelationships";
import type { FileCategory, FileSourceEvidence } from "@/types/repository";

interface Binding {
  module: string;
  member: string;
}

/** Symbols keep aliases usable and prevent a shadowed local name from matching an SDK. */
function readBindings(source: SourceFile) {
  const bindings = new Map<ts.Symbol, Binding>();
  const bind = (node: Node, binding: Binding) => {
    const symbol = node.getSymbol()?.compilerSymbol;
    if (symbol) bindings.set(symbol, binding);
  };
  const resolve = (node: Node): Binding | undefined => {
    if (Node.isIdentifier(node)) {
      const symbol = node.getSymbol()?.compilerSymbol;
      return symbol ? bindings.get(symbol) : undefined;
    }
    if (Node.isPropertyAccessExpression(node)) {
      const base = resolve(node.getExpression());
      return base ? { ...base, member: ["*", "default"].includes(base.member)
        ? node.getName() : `${base.member}.${node.getName()}` } : undefined;
    }
    if (Node.isCallExpression(node) || Node.isNewExpression(node) ||
        Node.isParenthesizedExpression(node) || Node.isAsExpression(node) ||
        Node.isNonNullExpression(node) || Node.isTypeAssertion(node) || Node.isSatisfiesExpression(node)) {
      return resolve(node.getExpression());
    }
    return undefined;
  };

  for (const declaration of source.getImportDeclarations()) {
    if (declaration.isTypeOnly()) continue;
    const moduleSpecifier = declaration.getModuleSpecifierValue();
    const defaultImport = declaration.getDefaultImport();
    const namespaceImport = declaration.getNamespaceImport();
    if (defaultImport) bind(defaultImport, { module: moduleSpecifier, member: "default" });
    if (namespaceImport) bind(namespaceImport, { module: moduleSpecifier, member: "*" });
    for (const imported of declaration.getNamedImports()) {
      if (!imported.isTypeOnly()) bind(imported.getAliasNode() ?? imported.getNameNode(), {
        module: moduleSpecifier, member: imported.getName(),
      });
    }
  }

  // Reuse local initializers to recognize SDK clients created in this file.
  for (const declaration of source.getDescendantsOfKind(SyntaxKind.VariableDeclaration)) {
    const initializer = declaration.getInitializer();
    if (!initializer) continue;
    if (Node.isCallExpression(initializer) && isGlobal(initializer.getExpression(), "require")) {
      const argument = initializer.getArguments()[0];
      if (!Node.isStringLiteral(argument)) continue;
      const name = declaration.getNameNode();
      if (Node.isIdentifier(name)) bind(name, { module: argument.getLiteralText(), member: "default" });
      if (Node.isObjectBindingPattern(name)) {
        for (const element of name.getElements()) bind(element.getNameNode(), {
          module: argument.getLiteralText(), member: element.getPropertyNameNode()?.getText() ?? element.getName(),
        });
      }
    } else {
      const binding = resolve(initializer);
      if (binding && Node.isIdentifier(declaration.getNameNode())) bind(declaration.getNameNode(), binding);
    }
  }
  return resolve;
}

function isGlobal(node: Node, name: string): boolean {
  return Node.isIdentifier(node) && node.getText() === name &&
    !node.getSymbol()?.getDeclarations().some((declaration) => declaration.getSourceFile() === node.getSourceFile());
}

function fromPackage(binding: Binding | undefined, ...packages: string[]): boolean {
  return !!binding && packages.some((name) => binding.module === name || binding.module.startsWith(`${name}/`));
}

function isContractImport(node: Node): boolean {
  // Older TS code often imports a type without the explicit `type` keyword.
  // With only type declarations in the module body, bound imports do not turn
  // the file into a runtime service. Bare side-effect imports stay distinct.
  return Node.isImportDeclaration(node) && (node.isTypeOnly() ||
    !!node.getDefaultImport() || !!node.getNamespaceImport() || node.getNamedImports().length > 0);
}

/**
 * Inspects the ASTs already created by module analysis. The shared project enables
 * allowJs before parsing so symbol checks work for JS as well as TS. No source is
 * reparsed, downloaded, or executed here.
 */
export function analyzeFileSourceEvidence(
  sourceFiles: ModuleSourceFile[],
  project: Project,
): Map<string, FileSourceEvidence> {
  const evidence = new Map<string, FileSourceEvidence>();

  for (const file of sourceFiles) {
    const source = project.getSourceFile(`/repository/${file.path}`);
    if (!source) continue;
    // A syntax failure leaves filename/path fallbacks available, rather than
    // treating missing AST evidence as proof that a responsibility is absent.
    if (project.getProgram().getSyntacticDiagnostics(source).length > 0) {
      evidence.set(file.path, { analyzed: false });
      continue;
    }
    const resolve = readBindings(source);
    let category: FileCategory | undefined;
    let categoryPriority = Infinity;
    // Specific source behavior takes precedence over broad state and utility clues.
    const add = (candidate: FileCategory, priority = 75) => {
      if (priority < categoryPriority) {
        category = candidate;
        categoryPriority = priority;
      }
    };
    const statements = source.getStatements();
    const declarationsOnly =
      statements.some((statement) => Node.isInterfaceDeclaration(statement) || Node.isTypeAliasDeclaration(statement) ||
        Node.isExportDeclaration(statement) && statement.isTypeOnly()) &&
      statements.every(
        (statement) =>
          Node.isEmptyStatement(statement) ||
          Node.isInterfaceDeclaration(statement) ||
          Node.isTypeAliasDeclaration(statement) ||
          isContractImport(statement) ||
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
        if (!Node.isSourceFile(parent) && !(Node.isBlock(parent) && Node.isFunctionLikeDeclaration(parent.getParent()))) return false;
        return parent.getStatements().slice(0, parent.getStatements().indexOf(statement)).every((previous) =>
          Node.isExpressionStatement(previous) && Node.isStringLiteral(previous.getExpression()));
      });
    const calls = source.getDescendantsOfKind(SyntaxKind.CallExpression);
    const invocations = [...calls, ...source.getDescendantsOfKind(SyntaxKind.NewExpression)];
    const exported = [...source.getExportedDeclarations().values()].flat()
      .filter((declaration) => declaration.getSourceFile() === source);
    const exportedFunctions = exported.filter((declaration) => Node.isFunctionDeclaration(declaration) ||
      Node.isVariableDeclaration(declaration) && !!declaration.getInitializer() &&
      (Node.isArrowFunction(declaration.getInitializer()) || Node.isFunctionExpression(declaration.getInitializer())));
    const exportedNames = new Set(source.getExportedDeclarations().keys());
    for (const declaration of exported) {
      if (Node.isFunctionDeclaration(declaration) || Node.isVariableDeclaration(declaration) || Node.isClassDeclaration(declaration)) {
        const name = declaration.getName();
        if (name) exportedNames.add(name);
      }
    }
    const renders = (node: Node): boolean => [node, ...node.getDescendants()].some((child) =>
      Node.isJsxElement(child) || Node.isJsxSelfClosingElement(child) || Node.isJsxFragment(child) ||
      Node.isCallExpression(child) && fromPackage(resolve(child.getExpression()), "react") &&
      resolve(child.getExpression())?.member === "createElement");
    let rendersUI = exported.some(renders) || exported.some((node) => Node.isClassDeclaration(node) &&
      fromPackage(node.getExtends() && resolve(node.getExtends()!.getExpression()), "react") &&
      ["Component", "PureComponent"].includes(resolve(node.getExtends()!.getExpression())?.member ?? ""));
    let createsContext = false;
    let providesContext = false;
    let callsHook = false;
    let responds = false;

    if (hasUseServerDirective) add("Application Logic", 0);
    if (declarationsOnly && statements.some((statement) => Node.isInterfaceDeclaration(statement) || Node.isTypeAliasDeclaration(statement))) {
      add("Data", 7);
    }

    for (const invocation of invocations) {
      const expression = invocation.getExpression();
      const binding = resolve(expression);
      const member = binding?.member ?? "";
      const method = member.split(".").at(-1) ?? "";
      if (fromPackage(binding, "react")) {
        if (method === "createContext") createsContext = true;
        if (["useState", "useReducer", "useSyncExternalStore"].includes(method)) add("Application Logic", 65);
      }
      if (binding && /^use[A-Z0-9]/.test(method)) callsHook = true;

      if (fromPackage(binding, "zustand", "zustand/vanilla", "redux", "@reduxjs/toolkit", "jotai", "recoil") &&
          ["default", "create", "createStore", "configureStore", "createSlice", "atom"].includes(method)) add("Application Logic", 22);
      if (fromPackage(binding, "@reduxjs/toolkit") && method === "createReducer") add("Application Logic", 23);

      if (fromPackage(binding, "next-auth", "@auth/core", "firebase/auth", "firebase-admin/auth", "@clerk/nextjs", "@clerk/clerk-react", "better-auth", "lucia", "jsonwebtoken", "jose") ||
          fromPackage(binding, "@supabase/supabase-js", "@supabase/ssr") && member.split(".").includes("auth") ||
          binding && /(?:^|\/)auth(?:\.[^/]+)?$/.test(binding.module) && /^(?:auth|signIn|signOut|getSession|verifyToken)$/.test(method)) {
        add("API & Integration", 40);
      }

      const database = fromPackage(binding, "@prisma/client", "@supabase/supabase-js", "@supabase/ssr", "pg", "mysql2", "mongodb", "mongoose", "drizzle-orm", "firebase/firestore", "firebase-admin/firestore");
      if (database && ["PrismaClient", "createClient", "createServerClient", "createBrowserClient", "Pool", "Client", "createPool", "createConnection", "MongoClient", "drizzle", "getFirestore", "connect"].includes(method)) {
        add("Data", 50);
      }
      if (database && ["from", "select", "query", "findMany", "findUnique", "findFirst", "insert", "update", "delete", "collection", "getDoc", "getDocs"].includes(method)) add("Data", 53);
      if (fromPackage(binding, "drizzle-orm", "mongoose", "sequelize") && ["pgTable", "mysqlTable", "sqliteTable", "Schema", "define"].includes(method)) add("Data", 51);
      if (fromPackage(binding, "zod", "yup", "joi", "valibot") && ["object", "string", "number", "boolean", "array", "enum", "union", "record", "tuple", "lazy"].includes(method)) add("Data", 52);

      if (isGlobal(expression, "fetch") || fromPackage(binding, "axios", "ky", "got", "node-fetch", "graphql-request")) add("API & Integration", 60);
      if (isGlobal(expression, "Response") || Node.isPropertyAccessExpression(expression) && isGlobal(expression.getExpression(), "Response") ||
          fromPackage(binding, "next/server") && member.startsWith("NextResponse")) responds = true;
      if (fromPackage(binding, "express", "fastify", "hono", "h3") && ["get", "post", "put", "patch", "delete", "route", "use", "defineEventHandler", "eventHandler"].includes(method)) add("API & Integration", 5);
      if (fromPackage(binding, "bullmq") && method === "Worker") add("Background Processing", 6);
      if (fromPackage(binding, "node-cron", "node-schedule") && ["schedule", "scheduleJob"].includes(method)) add("Background Processing", 6);

      if (Node.isPropertyAccessExpression(expression) && ["getItem", "setItem", "removeItem", "clear"].includes(expression.getName()) &&
          (isGlobal(expression.getExpression(), "localStorage") || isGlobal(expression.getExpression(), "sessionStorage"))) add("Data", 70);
    }

    for (const element of source.getDescendants().filter((node) => Node.isJsxOpeningElement(node) || Node.isJsxSelfClosingElement(node))) {
      const tag = element.getTagNameNode();
      const binding = resolve(tag);
      if (Node.isPropertyAccessExpression(tag) && tag.getName() === "Provider") {
        const context = resolve(tag.getExpression());
        if (fromPackage(context, "react") && context?.member === "createContext" ||
            context && (/Context$/.test(context.member) || /context/i.test(context.module))) providesContext = true;
      }
      if (fromPackage(binding, "react") && binding?.member === "createContext" ||
          fromPackage(binding, "react-redux") && binding?.member === "Provider") providesContext = true;
    }

    rendersUI ||= callsHook && exportedFunctions.some((node) =>
      (Node.isFunctionDeclaration(node) || Node.isVariableDeclaration(node)) && /^[A-Z]/.test(node.getName() ?? ""));
    if (createsContext) add("Application Logic", 20);
    if (providesContext) add("Application Logic", 21);
    if (rendersUI) {
      add("UI", 30);
    }
    if ([...exportedNames].some((name) => /^use[A-Z0-9]/.test(name)) && callsHook) add("Application Logic", 24);
    if (exportedFunctions.some((node) => (Node.isFunctionDeclaration(node) || Node.isVariableDeclaration(node)) && /Reducer$/.test(node.getName() ?? "")) && source.getDescendantsOfKind(SyntaxKind.SwitchStatement).length > 0) add("Application Logic", 23);
    if (responds && [...exportedNames].some((name) => /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|handler)$/.test(name))) add("API & Integration", 5);
    for (const declaration of exportedFunctions) {
      const fn = Node.isFunctionDeclaration(declaration) ? declaration :
        Node.isVariableDeclaration(declaration) ? declaration.getInitializer() : undefined;
      if (!fn || !(Node.isFunctionDeclaration(fn) || Node.isArrowFunction(fn) || Node.isFunctionExpression(fn))) continue;
      const parameters = fn.getParameters();
      const response = parameters[1];
      if (parameters.length >= 2 && /^(?:req|request)$/.test(parameters[0].getName()) && response &&
          /^(?:res|response)$/.test(response.getName()) && fn.getDescendantsOfKind(SyntaxKind.CallExpression).some((call) => {
            const expression = call.getExpression();
            return Node.isPropertyAccessExpression(expression) && ["json", "send", "end", "status"].includes(expression.getName()) &&
              expression.getExpression().getSymbol()?.compilerSymbol === response.getSymbol()?.compilerSymbol;
          })) add("API & Integration", 5);
    }

    // Pure exported calculations are stronger evidence than an uppercase .tsx
    // filename. Domain folders refine the category without treating all lib code as business logic.
    const arithmetic = source.getDescendantsOfKind(SyntaxKind.BinaryExpression).some((node) =>
      [SyntaxKind.PlusToken, SyntaxKind.MinusToken, SyntaxKind.AsteriskToken, SyntaxKind.SlashToken, SyntaxKind.PercentToken, SyntaxKind.AsteriskAsteriskToken].includes(node.getOperatorToken().getKind()));
    if (!category && exportedFunctions.length > 0 && arithmetic && calls.every((call) =>
      /^Math\./.test(call.getExpression().getText()))) {
      add(/(?:^|\/)(?:domain|business|rules|calculations)(?:\/|$)/i.test(file.path) ? "Business Logic" : "Application Logic");
    }
    evidence.set(file.path, {
      analyzed: true,
      ...(category ? { category } : {}),
    });
  }

  return evidence;
}
