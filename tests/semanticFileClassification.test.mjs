import assert from "node:assert/strict";
import test from "node:test";
import { Project } from "ts-morph";
import { analyzeModuleRelationships } from "../src/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships.ts";
import { analyzeFileSourceEvidence } from "../src/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence.ts";
import { classifyRepositoryFiles } from "../src/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts";
import { buildGraph } from "../src/components/organisms/RepositoryGraph/visualization/buildGraph.ts";
import { detectEntryPoints } from "../src/components/organisms/RepositoryDetail/analysis/detectEntryPoints.ts";

function analyze(sources, metadataPaths = []) {
  const paths = [...sources.map((file) => file.path), ...metadataPaths];
  const tree = { sha: "tree", items: paths.map((path) => ({
    path, name: path.split("/").at(-1), type: "file", sha: path,
  })) };
  const project = new Project({ useInMemoryFileSystem: true, skipLoadingLibFiles: true,
    compilerOptions: { allowJs: true },
  });
  const modules = analyzeModuleRelationships(sources, paths, undefined, project);
  const originalModules = structuredClone(modules);
  const asts = project.getSourceFiles().map((source) => source.compilerNode);
  const evidence = analyzeFileSourceEvidence(sources.map(({ path }) => ({ path, content: "" })), project);
  const classification = classifyRepositoryFiles(tree, evidence);
  assert.ok(project.getSourceFiles().every((source, index) => source.compilerNode === asts[index]),
    "classification must reuse the same ASTs");
  assert.deepEqual(modules, originalModules, "classification must not change relationship results");
  assert.ok(classification.files.every((file) => !("role" in file) && !("secondaryRoles" in file)));
  assert.ok([...evidence.values()].every((item) => Object.keys(item).every((key) => ["analyzed", "category"].includes(key))));
  return { tree, project, modules, evidence, classification,
    files: new Map(classification.files.map((file) => [file.path, file])) };
}

test("source semantics select a category despite ambiguous directories and mixed behavior", () => {
  const result = analyze([
    { path: "src/lib/menu.tsx", content: `
      import Link from 'next/link';
      import { useState as state } from 'react';
      export default function Menu() { const [open] = state(false); return <nav><Link href='/'>Home</Link>{open}</nav>; }
    ` },
    { path: "src/utils/security.ts", content: "import configure from 'next-auth'; export const auth = configure({});" },
    { path: "src/components/storage.ts", content: "import { PrismaClient as ORM } from '@prisma/client'; export const db = new ORM();" },
    { path: "src/config/settings.ts", content: "import { z as schema } from 'zod'; export const settings = schema.object({ name: schema.string() });" },
    { path: "src/lib/tables.ts", content: "import { pgTable, text } from 'drizzle-orm/pg-core'; export const users = pgTable('users', { name: text('name') });" },
    { path: "src/hooks/useCart.ts", content: "import { useState } from 'react'; export function useCart() { return useState([]); }" },
    { path: "src/services/state.ts", content: "import { create as makeStore } from 'zustand'; export const useCart = makeStore(() => ({ count: 0 }));" },
    { path: "src/services/Panel.tsx", content: "export function Panel() { fetch('/api/data'); return <section/>; }" },
    { path: "src/components/Math.tsx", content: "export function add(a: number, b: number) { return a + b; }" },
    { path: "src/domain/pricing.ts", content: "export const price = (value: number) => value * 1.2;" },
    { path: "src/lib/session.ts", content: "export function save(value: string) { localStorage.setItem('session', value); }" },
    { path: "src/lib/Link.js", content: "import Link from 'next/link'; export default function HomeLink() { return <Link href='/'>Home</Link>; }" },
    { path: "src/lib/render.ts", content: "import { createElement as h } from 'react'; export function Card() { return h('div'); }" },
    { path: "src/models/cart.ts", content: "import { Product } from './product'; export interface Cart { product: Product }" },
  ]);
  const expected = [
    ["src/lib/menu.tsx", "UI"],
    ["src/utils/security.ts", "API & Integration"],
    ["src/components/storage.ts", "Data"],
    ["src/config/settings.ts", "Data"],
    ["src/lib/tables.ts", "Data"],
    ["src/hooks/useCart.ts", "Application Logic"],
    ["src/services/state.ts", "Application Logic"],
    ["src/services/Panel.tsx", "UI"],
    ["src/components/Math.tsx", "Application Logic"],
    ["src/domain/pricing.ts", "Business Logic"],
    ["src/lib/session.ts", "Data"],
    ["src/lib/Link.js", "UI"],
    ["src/lib/render.ts", "UI"],
    ["src/models/cart.ts", "Data"],
  ];
  for (const [path, category] of expected) {
    const file = result.files.get(path);
    assert.equal(file.category, category, path);
  }
  const graph = buildGraph(result.classification, result.modules);
  assert.equal(graph.nodes.find((node) => node.path === "src/lib/menu.tsx").category, "UI");
  assert.equal(graph.nodes.find((node) => node.path === "src/components/storage.ts").category, "Data");
});

test("framework, test, config, and generated priorities survive source evidence", () => {
  const result = analyze([
    { path: "src/app/api/login/route.ts", content: `
      import { PrismaClient } from '@prisma/client'; import setup from 'next-auth';
      const db = new PrismaClient(); setup({});
      export async function POST() { return Response.json({ ok: true }); }
    ` },
    { path: "tests/Login.test.tsx", content: "import setup from 'next-auth'; setup({}); export function Test() { return <div/>; }" },
    { path: "src/generated/client.ts", content: "import { PrismaClient } from '@prisma/client'; export const db = new PrismaClient();" },
    { path: "next.config.ts", content: "export function sum(a: number, b: number) { return a + b; }" },
  ]);
  const route = result.files.get("src/app/api/login/route.ts");
  assert.equal(route.category, "API & Integration");
  assert.equal(result.files.get("tests/Login.test.tsx").category, "Testing");
  assert.equal(result.files.get("src/generated/client.ts").category, "API & Integration");
  assert.equal(result.files.get("next.config.ts").category, "Configuration");
  assert.deepEqual(detectEntryPoints(result.tree, result.classification, result.modules), [
    { path: "src/app/api/login/route.ts", type: "API Route", route: "/api/login" },
  ]);
  assert.equal(Object.values(result.classification.counts).reduce((sum, count) => sum + count, 0), 4);
});

test("uses bound symbols and AST syntax rather than text coincidences", () => {
  const result = analyze([
    { path: "src/components/Fake.tsx", content: "const text = 'createContext .Provider use server <nav>'; export default text;" },
    { path: "src/lib/shadow.ts", content: "import { createContext } from 'react'; export function run(createContext: Function) { return createContext(null); }" },
    { path: "src/components/types.ts", content: "import type { PrismaClient } from '@prisma/client'; export interface Config { db: PrismaClient }" },
    { path: "src/lib/local.ts", content: "function createContext(value: unknown) { return value; } export const context = createContext(null);" },
    { path: "src/lib/unused.ts", content: "import { PrismaClient } from '@prisma/client'; export const version = 1;" },
    { path: "src/lib/late.ts", content: "export async function run() { const value = 1; 'use server'; return value; }" },
    { path: "src/lib/common.ts", content: "const { createStore: store } = require('redux'); export const state = store(() => 0);" },
    { path: "src/routes/users.ts", content: "import { Router as makeRouter } from 'express'; const router = makeRouter(); router.get('/', (req, res) => res.json([])); export default router;" },
  ]);
  assert.equal(result.files.get("src/components/Fake.tsx").category, "Other");
  for (const path of ["src/lib/shadow.ts", "src/lib/local.ts", "src/lib/unused.ts", "src/lib/late.ts"]) {
    assert.equal(result.files.get(path).category, "Application Logic", path);
  }
  assert.equal(result.files.get("src/components/types.ts").category, "Data");
  assert.equal(result.files.get("src/lib/common.ts").category, "Application Logic");
  assert.equal(result.files.get("src/routes/users.ts").category, "API & Integration");
});

test("metadata formats and path identities work without source or extra ASTs", () => {
  const paths = ["src/ui/theme.module.css", "public/icon.svg", "data/items.json", "schemas/order.schema.json",
    "src/locales/en.json", "config/app.json", "data/table.csv", "src/workers/sync.ts", "src/use-cases/checkout.ts",
    "apps/web/src/app/page.tsx", "src/components/Card.tsx", "packages/ui/src/components/Card.tsx",
    "src/components/Card.vue", "src/components/Card.svelte", "data/settings.jsonc", "pnpm-workspace.yaml"];
  const result = analyze([], paths);
  assert.deepEqual(paths.map((path) => result.files.get(path).category), [
    "UI", "Assets", "Data", "Data", "Data", "Configuration", "Data", "Background Processing",
    "Business Logic", "Routing", "UI", "UI", "UI", "UI", "Data", "Configuration",
  ]);
  const graph = buildGraph(result.classification, result.modules);
  assert.equal(new Set(graph.nodes.map((node) => node.id)).size, paths.length);
  assert.equal(result.files.get("public/icon.svg").format, ".svg");
  assert.equal(result.project.getSourceFiles().length, 0);
  const duplicates = classifyRepositoryFiles({ ...result.tree, items: [...result.tree.items, result.tree.items[0]] });
  assert.equal(duplicates.files.length, paths.length);
  assert.equal(Object.values(duplicates.counts).reduce((sum, count) => sum + count, 0), paths.length);
});

test("supports default hooks, providers, class components, and syntax-error fallbacks", () => {
  const result = analyze([
    { path: "src/state/context.tsx", content: "import { createContext as context } from 'react'; export const Cart = context(null); export function CartProvider() { return <Cart.Provider value={null}/>; }" },
    { path: "src/state/provider.tsx", content: "import CartContext from './CartContext'; export default function Provider() { return <CartContext.Provider value={null}/>; }" },
    { path: "src/lib/useFlag.ts", content: "import * as React from 'react'; export default function useFlag() { return React.useState(false); }" },
    { path: "src/lib/Empty.tsx", content: "import { Component } from 'react'; export class Empty extends Component { render() { return null; } }" },
    { path: "src/lib/directive.ts", content: "export async function run() { 'use strict'; 'use server'; }" },
    { path: "src/lib/handler.ts", content: "export default function handler(req, res) { res.json({ ok: true }); }" },
    { path: "src/components/Broken.tsx", content: "export function Broken( { return <div/>;" },
    { path: "src/lib/empty.ts", content: ";" },
  ]);
  assert.equal(result.files.get("src/state/context.tsx").category, "Application Logic");
  assert.equal(result.files.get("src/state/provider.tsx").category, "Application Logic");
  assert.equal(result.files.get("src/lib/useFlag.ts").category, "Application Logic");
  assert.equal(result.files.get("src/lib/Empty.tsx").category, "UI");
  assert.equal(result.files.get("src/lib/directive.ts").category, "Application Logic");
  assert.equal(result.files.get("src/lib/handler.ts").category, "API & Integration");
  assert.equal(result.evidence.get("src/components/Broken.tsx").analyzed, false);
  assert.equal(result.files.get("src/components/Broken.tsx").category, "UI");
  assert.equal(result.files.get("src/lib/empty.ts").category, "Application Logic");
});
