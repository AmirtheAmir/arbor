import { posix } from "node:path";
import { Node, SyntaxKind, type Project } from "ts-morph";
import type {
  ModuleRelationship,
  ModuleSourceFile,
  RepositoryReferenceMode,
  RepositoryReferenceResolver,
} from "@/types/moduleRelationships";

interface ResourceReference {
  reference: string;
  value: string;
  mode: RepositoryReferenceMode;
  kind: ModuleRelationship["kind"];
}

const SCRIPT = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const STYLESHEET = /\.(?:css|scss|sass|less)$/i;
const MARKUP = /\.(?:svg|html?|xhtml)$/i;

/** The archive retains text needed for analysis, never image/font binaries. */
export function isRepositoryAnalysisTextFile(path: string): boolean {
  return SCRIPT.test(path) || STYLESHEET.test(path) || MARKUP.test(path);
}

export function deduplicateRelationships(relationships: ModuleRelationship[]): ModuleRelationship[] {
  const seen = new Set<string>();
  return relationships.filter((edge) => {
    const key = JSON.stringify([edge.from, edge.to, edge.kind, edge.moduleSpecifier]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function quoted(text: string, start: number) {
  const quote = text[start];
  let end = start + 1;
  while (end < text.length) {
    if (text[end] === "\\") { end += 2; continue; }
    if (text[end] === quote) return { value: text.slice(start + 1, end), end: end + 1 };
    end += 1;
  }
  return null;
}

function cssValue(value: string): string {
  return value.replace(/\\([\da-f]{1,6})\s?|\\([^\r\n])/gi, (_match, hex: string | undefined, char: string) => {
    if (!hex) return char;
    const point = Number.parseInt(hex, 16);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "\uFFFD";
  });
}

function cssTrivia(text: string, start: number): number {
  let index = start;
  while (index < text.length) {
    if (/\s/.test(text[index])) index += 1;
    else if (text.startsWith("/*", index)) {
      const end = text.indexOf("*/", index + 2);
      index = end === -1 ? text.length : end + 2;
    } else break;
  }
  return index;
}

function cssUrl(text: string, start: number) {
  const prefix = /^url\s*\(/i.exec(text.slice(start));
  if (!prefix) return null;
  const content = cssTrivia(text, start + prefix[0].length);
  if (["'", '"'].includes(text[content])) {
    const value = quoted(text, content);
    if (!value) return { value: null, end: text.length };
    const close = cssTrivia(text, value.end);
    return text[close] === ")" ? { value: value.value, end: close + 1 } : { value: null, end: close };
  }
  let end = content;
  while (end < text.length && text[end] !== ")") {
    if (text[end] === "\\") end += 1;
    end += 1;
  }
  // Even malformed tokens consume everything scanned. Returning null here used
  // to retry at each nested `url(` and scan the same suffix quadratically.
  if (end >= text.length) return { value: null, end: text.length };
  const value = text.slice(content, end).trim();
  if (/["'(]/.test(value)) return { value: null, end: end + 1 };
  return { value, end: end + 1 };
}

/** Conservative CSS tokens: comments and ordinary strings cannot invent URLs. */
function stylesheetReferences(text: string): ResourceReference[] {
  const references: ResourceReference[] = [];
  const add = (value: string, kind: ResourceReference["kind"]) => references.push({
    reference: value, value: cssValue(value), kind,
    mode: kind === "stylesheet-import" ? "stylesheet" : "resource",
  });
  let index = 0;
  while (index < text.length) {
    if (text.startsWith("/*", index)) { index = cssTrivia(text, index); continue; }
    if (text.startsWith("//", index)) {
      const end = text.indexOf("\n", index + 2);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (["'", '"'].includes(text[index])) { index = quoted(text, index)?.end ?? text.length; continue; }
    const atRule = text[index] === "@" ? /^@(import|use|forward)\b/i.exec(text.slice(index)) : null;
    if (atRule) {
      index = cssTrivia(text, index + atRule[0].length);
      while (index < text.length) {
        const value = ["'", '"'].includes(text[index]) ? quoted(text, index) : cssUrl(text, index);
        if (!value) break;
        if (value.value !== null) add(value.value, "stylesheet-import");
        index = cssTrivia(text, value.end);
        if (value.value === null) break;
        if (text[index] !== "," || atRule[1].toLowerCase() !== "import") break;
        index = cssTrivia(text, index + 1);
      }
      continue;
    }
    const composition = /[c@]/i.test(text[index]) ? /^(?:composes\s*:|@value\b)/i.exec(text.slice(index)) : null;
    if (composition) {
      index += composition[0].length;
      while (index < text.length && !/[;{}\r\n]/.test(text[index])) {
        if (text.startsWith("/*", index)) { index = cssTrivia(text, index); continue; }
        if (["'", '"'].includes(text[index])) { index = quoted(text, index)?.end ?? text.length; continue; }
        const from = /^from\b/i.exec(text.slice(index));
        if (from) {
          const start = cssTrivia(text, index + from[0].length);
          const value = ["'", '"'].includes(text[start]) ? quoted(text, start) : null;
          if (value) { add(value.value, "stylesheet-import"); index = value.end; break; }
        }
        index += 1;
      }
      continue;
    }
    const url = /u/i.test(text[index]) && (index === 0 || !/[\w-]/.test(text[index - 1])) ? cssUrl(text, index) : null;
    if (url) {
      if (url.value !== null) add(url.value, "asset-reference");
      index = url.end;
      continue;
    }
    index += 1;
  }
  return references;
}

function htmlValue(value: string): string {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, (entity) => {
    const named: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&apos;": "'", "&lt;": "<", "&gt;": ">" };
    if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
    const point = entity[2].toLowerCase() === "x" ? Number.parseInt(entity.slice(3, -1), 16) : Number.parseInt(entity.slice(2, -1), 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "\uFFFD";
  });
}

function srcsetValues(value: string): string[] {
  const values: string[] = [];
  let index = 0;
  while (index < value.length) {
    while (/[\s,]/.test(value[index] ?? "") && index < value.length) index += 1;
    const start = index;
    while (index < value.length && !/\s/.test(value[index])) index += 1;
    const token = value.slice(start, index);
    if (!token) break;
    values.push(token.replace(/,+$/, ""));
    if (token.endsWith(",")) continue;
    let parentheses = 0;
    while (index < value.length) {
      if (value[index] === "(") parentheses += 1;
      if (value[index] === ")") parentheses -= 1;
      if (value[index++] === "," && parentheses === 0) break;
    }
  }
  return values;
}

const RESOURCE_ATTRIBUTES = new Set(["src", "href", "xlink:href", "xlinkhref", "poster", "data", "background"]);
const CSS_RESOURCE_ATTRIBUTES = new Set(["style", "fill", "stroke", "filter", "clip-path", "clippath", "mask",
  "marker-start", "marker-mid", "marker-end", "markerstart", "markermid", "markerend", "cursor"]);

function attributeReferences(name: string, value: string, decodeEntities = true): ResourceReference[] {
  const decode = (text: string) => decodeEntities ? htmlValue(text) : text;
  if (name === "srcset" || name === "imagesrcset") return srcsetValues(value).map((reference) => ({
    reference, value: decode(reference), mode: "resource", kind: "asset-reference",
  }));
  if (RESOURCE_ATTRIBUTES.has(name)) return [{ reference: value, value: decode(value), mode: "resource", kind: "asset-reference" }];
  if (CSS_RESOURCE_ATTRIBUTES.has(name)) return stylesheetReferences(value).map((reference) => ({ ...reference,
    value: decode(reference.value).replace(/^(['"])([\s\S]*)\1$/, "$2"),
  }));
  return [];
}

/** Read only real tags and resource attributes, skipping comments and script bodies. */
function markupReferences(text: string) {
  const references: ResourceReference[] = [];
  let base: string | undefined;
  let uncertainBase = false;
  let index = 0;
  while ((index = text.indexOf("<", index)) !== -1) {
    if (text.startsWith("<!--", index)) {
      const end = text.indexOf("-->", index + 4);
      index = end === -1 ? text.length : end + 3;
      continue;
    }
    if (text.startsWith("<![CDATA[", index)) {
      const end = text.indexOf("]]>", index + 9);
      index = end === -1 ? text.length : end + 3;
      continue;
    }
    const opening = /^<\??([\w:-]+)\b/.exec(text.slice(index));
    if (!opening) { index += 1; continue; }
    const tag = opening[1].toLowerCase();
    let cursor = index + opening[0].length;
    const attributes = new Map<string, string>();
    while (cursor < text.length && text[cursor] !== ">") {
      if (/[\s/?]/.test(text[cursor])) { cursor += 1; continue; }
      const name = /^[^\s=/>]+/.exec(text.slice(cursor))?.[0];
      if (!name) { cursor += 1; continue; }
      cursor += name.length;
      while (/\s/.test(text[cursor] ?? "") && cursor < text.length) cursor += 1;
      if (text[cursor] !== "=") continue;
      cursor += 1;
      while (/\s/.test(text[cursor] ?? "") && cursor < text.length) cursor += 1;
      let value: string;
      if (["'", '"'].includes(text[cursor])) {
        // HTML/XML quotes do not use JavaScript backslash escaping.
        const end = text.indexOf(text[cursor], cursor + 1);
        if (end === -1) { cursor = text.length; break; }
        value = text.slice(cursor + 1, end); cursor = end + 1;
      } else {
        const match = /^[^\s>]+/.exec(text.slice(cursor));
        value = match?.[0] ?? ""; cursor += value.length;
      }
      if (!attributes.has(name.toLowerCase())) attributes.set(name.toLowerCase(), value);
    }
    index = cursor + 1;
    if (attributes.has("xml:base")) uncertainBase = true;
    if (tag === "base") { base ??= attributes.has("href") ? htmlValue(attributes.get("href")!) : undefined; continue; }
    for (const [name, value] of attributes) {
      const attributeResources = attributeReferences(name, value);
      const stylesheetLink = name === "href" && (tag === "xml-stylesheet" ||
        tag === "link" && (attributes.get("rel") ?? "").toLowerCase().split(/\s+/).includes("stylesheet"));
      references.push(...attributeResources.map((reference) => stylesheetLink ? { ...reference, kind: "stylesheet-import" as const } : reference));
    }
    if ((tag === "script" || tag === "style") && text[cursor - 1] !== "/") {
      const close = new RegExp(`</${tag}\\s*>`, "gi");
      close.lastIndex = index;
      const end = close.exec(text);
      if (tag === "style") references.push(...stylesheetReferences(text.slice(index, end?.index ?? text.length)));
      index = end ? close.lastIndex : text.length;
    }
  }
  return { references, base, uncertainBase };
}

function literal(node: Node | undefined): string | null {
  return node && (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) ? node.getLiteralText() : null;
}

function globalName(node: Node, name: string): boolean {
  return Node.isIdentifier(node) && node.getText() === name &&
    !node.getSymbol()?.getDeclarations().some((declaration) => declaration.getSourceFile() === node.getSourceFile());
}

/** Combine resource text with already-parsed JS ASTs; no repository code is executed. */
export function analyzeResourceRelationships(
  files: ModuleSourceFile[],
  repositoryFilePaths: string[],
  project: Project,
  resolve: RepositoryReferenceResolver,
  importKind: (path: string) => ModuleRelationship["kind"],
): ModuleRelationship[] {
  const paths = new Set(repositoryFilePaths);
  const relationships: ModuleRelationship[] = [];
  for (const file of files) {
    if (!paths.has(file.path)) continue;
    const add = (reference: ResourceReference, sourcePath = file.path) => {
      const target = resolve(sourcePath, reference.value, reference.mode).resolvedPath;
      if (target && paths.has(target)) relationships.push({ from: file.path, to: target,
        kind: reference.kind === "import" ? importKind(target) : reference.kind,
        moduleSpecifier: reference.reference,
      });
    };
    if (STYLESHEET.test(file.path)) {
      for (const reference of stylesheetReferences(file.content)) add(reference);
    } else if (MARKUP.test(file.path)) {
      const markup = markupReferences(file.content);
      if (markup.uncertainBase || markup.base && /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(markup.base)) continue;
      for (const reference of markup.references) {
        let sourcePath = file.path;
        if (markup.base && !reference.value.startsWith("/")) {
          const base = markup.base.split(/[?#]/, 1)[0];
          const directory = base.endsWith("/") ? base : `${posix.dirname(base)}/`;
          if (directory.startsWith("/")) reference.value = `${directory}${reference.value}`;
          else sourcePath = posix.join(posix.dirname(file.path), directory, "__base__.html");
        }
        add(reference, sourcePath);
      }
    } else if (SCRIPT.test(file.path)) {
      const source = project.getSourceFile(`/repository/${file.path}`);
      if (!source) continue;
      for (const call of source.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expression = call.getExpression();
        const value = literal(call.getArguments()[0]);
        if (value === null) continue;
        if (expression.getKind() === SyntaxKind.ImportKeyword || globalName(expression, "require")) {
          add({ reference: value, value, mode: "module", kind: "import" });
        } else if (globalName(expression, "fetch") && /\.json(?:[?#]|$)/i.test(value)) {
          add({ reference: value, value, mode: "resource", kind: "asset-reference" });
        }
      }
      for (const expression of source.getDescendantsOfKind(SyntaxKind.NewExpression)) {
        const value = literal(expression.getArguments()[0]);
        if (value !== null && globalName(expression.getExpression(), "URL") && expression.getArguments()[1]?.getText() === "import.meta.url") {
          add({ reference: value, value, mode: "resource", kind: "asset-reference" });
        }
      }
      for (const attribute of source.getDescendantsOfKind(SyntaxKind.JsxAttribute)) {
        const initializer = attribute.getInitializer();
        const value = literal(initializer && Node.isJsxExpression(initializer) ? initializer.getExpression() : initializer);
        if (value === null) continue;
        const name = attribute.getNameNode().getText().toLowerCase();
        const tag = attribute.getParent().getParent();
        const stylesheetLink = name === "href" && (Node.isJsxOpeningElement(tag) || Node.isJsxSelfClosingElement(tag)) &&
          tag.getTagNameNode().getText() === "link" && tag.getAttributes().some((item) => {
            if (!Node.isJsxAttribute(item) || item.getNameNode().getText().toLowerCase() !== "rel") return false;
            const rel = item.getInitializer();
            return (literal(rel && Node.isJsxExpression(rel) ? rel.getExpression() : rel) ?? "").toLowerCase().split(/\s+/).includes("stylesheet");
          });
        for (const reference of attributeReferences(name, value, !initializer || !Node.isJsxExpression(initializer))) {
          add(stylesheetLink ? { ...reference, kind: "stylesheet-import" } : reference);
        }
      }
      for (const property of source.getDescendantsOfKind(SyntaxKind.PropertyAssignment)) {
        if (!/^(?:background(?:Image)?|mask(?:Image)?|listStyle(?:Image)?|cursor|filter|clipPath|fill|stroke)$/.test(property.getName())) continue;
        const value = literal(property.getInitializer());
        if (value !== null) for (const reference of stylesheetReferences(value)) add(reference);
      }
    }
  }
  return deduplicateRelationships(relationships);
}
