import { Node, type Expression, type Project } from "ts-morph";
import type {
  ModuleAnalysisResult,
  ModuleSourceFile,
} from "@/types/moduleRelationships";
import type { ExternalService } from "@/types/repository";

type ServiceName =
  | "Supabase"
  | "Firebase"
  | "Stripe"
  | "Axios"
  | "Fetch API"
  | "AWS SDK"
  | "Prisma";
const SERVICE_ORDER: ServiceName[] = [
  "Supabase",
  "Firebase",
  "Stripe",
  "Axios",
  "Fetch API",
  "AWS SDK",
  "Prisma",
];
const SERVICE_CATEGORIES: Record<ServiceName, ExternalService["category"]> = {
  Supabase: "External Service",
  Firebase: "External Service",
  Stripe: "External Service",
  Axios: "HTTP Client",
  "Fetch API": "HTTP Client",
  "AWS SDK": "External Service",
  Prisma: "Database Tooling",
};
const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete"]);
const PRISMA_METHODS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "create",
  "createMany",
  "update",
  "updateMany",
  "upsert",
  "delete",
  "deleteMany",
  "count",
  "aggregate",
  "groupBy",
  "$queryRaw",
  "$executeRaw",
]);
const FIREBASE_METHODS = new Set([
  "getDoc",
  "getDocs",
  "addDoc",
  "setDoc",
  "updateDoc",
  "deleteDoc",
  "signInWithEmailAndPassword",
  "createUserWithEmailAndPassword",
  "signOut",
]);
const STRIPE_HTTP_METHODS: Record<string, string> = {
  create: "POST",
  retrieve: "GET",
  list: "GET",
  update: "POST",
  del: "DELETE",
};

/** Map known runtime package imports to the integration they establish. */
function serviceForPackage(specifier: string): ServiceName | null {
  if (specifier === "@supabase/supabase-js") return "Supabase";
  if (
    specifier === "firebase" ||
    specifier.startsWith("firebase/") ||
    specifier === "firebase-admin" ||
    specifier.startsWith("firebase-admin/")
  )
    return "Firebase";
  if (specifier === "stripe" || specifier === "@stripe/stripe-js")
    return "Stripe";
  if (specifier === "axios") return "Axios";
  if (specifier === "aws-sdk" || specifier.startsWith("@aws-sdk/"))
    return "AWS SDK";
  if (specifier === "@prisma/client") return "Prisma";
  return null;
}

/** Returns a call's property chain, including calls within a fluent chain. */
function accessParts(expression: Expression): string[] | null {
  if (Node.isIdentifier(expression)) return [expression.getText()];
  if (Node.isPropertyAccessExpression(expression)) {
    const base = accessParts(expression.getExpression());
    return base ? [...base, expression.getName()] : null;
  }
  if (Node.isCallExpression(expression))
    return accessParts(expression.getExpression());
  return null;
}

/** Read only literal HTTP methods; expressions have no reliable static value. */
function stringValue(node: Node | undefined): string | null {
  return node &&
    (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node))
    ? node.getLiteralValue()
    : null;
}

/**
 * Uses the ts-morph project already parsed for module analysis. Package imports
 * establish integration evidence; operations are recorded only when a call is
 * tied to an imported SDK/client binding or a fetch call with a literal external URL.
 * Exported client objects and factories can be followed through static imports.
 */
export function detectExternalServices(
  sourceFiles: ModuleSourceFile[],
  modules: ModuleAnalysisResult,
  project: Project,
): ExternalService[] {
  const fileBindings = new Map<string, Map<ServiceName, Set<string>>>();
  const evidence = new Map<
    ServiceName,
    { operations: Set<string>; paths: Set<string> }
  >();
  const record = (name: ServiceName, path: string, operation?: string) => {
    let item = evidence.get(name);
    if (!item) {
      item = { operations: new Set(), paths: new Set() };
      evidence.set(name, item);
    }
    item.paths.add(path);
    if (operation) item.operations.add(operation);
  };

  for (const file of sourceFiles) {
    const source = project.getSourceFileOrThrow(`/repository/${file.path}`);
    const bindings = new Map<ServiceName, Set<string>>();
    const addBinding = (name: ServiceName, local: string) => {
      if (!bindings.has(name)) bindings.set(name, new Set());
      bindings.get(name)!.add(local);
    };

    for (const declaration of source.getImportDeclarations()) {
      if (declaration.isTypeOnly()) continue;
      const name = serviceForPackage(declaration.getModuleSpecifierValue());
      if (!name) continue;
      const defaultImport = declaration.getDefaultImport();
      const namespaceImport = declaration.getNamespaceImport();
      const runtimeNamed = declaration
        .getNamedImports()
        .filter((imported) => !imported.isTypeOnly());
      if (
        !defaultImport &&
        !namespaceImport &&
        declaration.getNamedImports().length > 0 &&
        runtimeNamed.length === 0
      )
        continue;
      record(name, file.path);
      if (defaultImport) addBinding(name, defaultImport.getText());
      if (namespaceImport) addBinding(name, namespaceImport.getText());
      for (const imported of runtimeNamed) {
        addBinding(
          name,
          imported.getAliasNode()?.getText() ?? imported.getName(),
        );
      }
    }

    // Support common `const sdk = require("package")` imports as well.
    for (const declaration of source
      .getDescendants()
      .filter(Node.isVariableDeclaration)) {
      const initializer = declaration.getInitializer();
      if (
        !initializer ||
        !Node.isCallExpression(initializer) ||
        initializer.getExpression().getText() !== "require"
      )
        continue;
      const name = serviceForPackage(
        stringValue(initializer.getArguments()[0]) ?? "",
      );
      if (name) {
        record(name, file.path);
        addBinding(name, declaration.getName());
      }
    }

    fileBindings.set(file.path, bindings);
  }

  // Follow client objects and factories across imports until no new bindings
  // appear. A fixed number of passes would depend on source-file ordering.
  let changed = true;
  while (changed) {
    changed = false;
    for (const file of sourceFiles) {
      const source = project.getSourceFileOrThrow(`/repository/${file.path}`);
      const bindings = fileBindings.get(file.path)!;
      for (const declaration of source
        .getDescendants()
        .filter(Node.isVariableDeclaration)) {
        const initializer = declaration.getInitializer();
        const expression =
          initializer && Node.isNewExpression(initializer)
            ? initializer.getExpression()
            : initializer && Node.isCallExpression(initializer)
              ? initializer.getExpression()
              : initializer;
        const root =
          expression &&
          (Node.isIdentifier(expression) ||
            Node.isPropertyAccessExpression(expression))
            ? accessParts(expression)?.[0]
            : null;
        if (!root) continue;
        for (const locals of bindings.values()) {
          if (locals.has(root) && !locals.has(declaration.getName())) {
            locals.add(declaration.getName());
            changed = true;
          }
        }
      }
      // An exported factory can return an SDK client without exporting the
      // client variable itself (for example, getSupabase() in Aruna).
      for (const declaration of source.getFunctions()) {
        const functionName = declaration.getName();
        if (!declaration.isExported() || !functionName) continue;
        for (const returned of declaration
          .getDescendants()
          .filter(Node.isReturnStatement)) {
          const expression = returned.getExpression();
          const root =
            expression && Node.isCallExpression(expression)
              ? accessParts(expression.getExpression())?.[0]
              : expression && Node.isIdentifier(expression)
                ? expression.getText()
                : null;
          if (!root) continue;
          for (const locals of bindings.values()) {
            if (locals.has(root) && !locals.has(functionName)) {
              locals.add(functionName);
              changed = true;
            }
          }
        }
      }
      for (const imported of modules.imports.filter(
        (item) => item.filePath === file.path && item.resolvedPath,
      )) {
        const remote = fileBindings.get(imported.resolvedPath!);
        if (!remote) continue;
        for (const [name, locals] of remote) {
          for (const named of imported.namedImports) {
            if (!named.isTypeOnly && locals.has(named.name)) {
              if (!bindings.has(name)) bindings.set(name, new Set());
              const localBindings = bindings.get(name)!;
              if (!localBindings.has(named.localName)) {
                localBindings.add(named.localName);
                record(name, file.path);
                changed = true;
              }
            }
          }
        }
      }
    }
  }

  for (const file of sourceFiles) {
    const source = project.getSourceFileOrThrow(`/repository/${file.path}`);
    const bindings = fileBindings.get(file.path)!;
    for (const call of source.getDescendants().filter(Node.isCallExpression)) {
      const parts = accessParts(call.getExpression());
      if (!parts) continue;
      const [root] = parts;
      const method = parts.at(-1)!;
      const has = (name: ServiceName) => bindings.get(name)?.has(root) ?? false;

      if (
        has("Supabase") &&
        parts.includes("from") &&
        ["select", "insert", "update", "delete"].includes(method)
      ) {
        record("Supabase", file.path, method.toUpperCase());
      }
      if (has("Stripe") && parts.length >= 3 && STRIPE_HTTP_METHODS[method]) {
        record("Stripe", file.path, STRIPE_HTTP_METHODS[method]);
      }
      if (has("Axios") && HTTP_METHODS.has(method)) {
        record("Axios", file.path, method.toUpperCase());
      }
      if (has("Axios") && parts.length === 1) {
        const options = call.getArguments()[0];
        if (options && Node.isObjectLiteralExpression(options)) {
          const property = options.getProperty("method");
          const value =
            property && Node.isPropertyAssignment(property)
              ? stringValue(property.getInitializer())?.toUpperCase()
              : null;
          if (value && HTTP_METHODS.has(value.toLowerCase()))
            record("Axios", file.path, value);
        }
      }
      if (
        has("Prisma") &&
        (parts.length >= 3 || method.startsWith("$")) &&
        PRISMA_METHODS.has(method)
      ) {
        record("Prisma", file.path, method);
      }
      if (has("Firebase") && FIREBASE_METHODS.has(method)) {
        record("Firebase", file.path, method);
      }
      if (root === "fetch" && parts.length === 1) {
        // A locally declared function called fetch is not evidence of the Web API.
        const localFetch = call
          .getExpression()
          .getSymbol()
          ?.getDeclarations()
          .some((declaration) => declaration.getSourceFile() === source);
        if (localFetch) continue;
        // A relative URL is this application's own route. Dynamic targets do
        // not prove an external destination, so neither is an external service.
        const target = stringValue(call.getArguments()[0]);
        if (!target || !/^https?:\/\//i.test(target)) continue;
        const options = call.getArguments()[1];
        let methodName = "GET";
        if (options && Node.isObjectLiteralExpression(options)) {
          const property = options.getProperty("method");
          const value =
            property && Node.isPropertyAssignment(property)
              ? stringValue(property.getInitializer())
              : null;
          if (!value) methodName = "";
          else methodName = value.toUpperCase();
        } else if (options) {
          methodName = "";
        }
        record("Fetch API", file.path, methodName || undefined);
      }
    }

    // AWS command constructors state the SDK operation explicitly. A generic
    // `.send()` call does not reveal which operation was sent.
    for (const creation of source
      .getDescendants()
      .filter(Node.isNewExpression)) {
      const command = creation.getExpression().getText();
      if (
        bindings.get("AWS SDK")?.has(command) &&
        command.endsWith("Command")
      ) {
        record("AWS SDK", file.path, command.slice(0, -"Command".length));
      }
    }
  }

  return SERVICE_ORDER.flatMap((name) => {
    const item = evidence.get(name);
    return item
      ? [
          {
            name,
            category: SERVICE_CATEGORIES[name],
            operations: [...item.operations].sort(),
            filePaths: [...item.paths].sort(),
          },
        ]
      : [];
  });
}
