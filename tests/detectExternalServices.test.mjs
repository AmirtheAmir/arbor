import assert from "node:assert/strict";
import test from "node:test";
import { Project } from "ts-morph";
import { analyzeModuleRelationships } from "../src/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships.ts";
import { detectExternalServices } from "../src/components/organisms/RepositoryDetail/analysis/detectExternalServices.ts";

function detect(files) {
  const project = new Project({ useInMemoryFileSystem: true, skipLoadingLibFiles: true });
  const sourceFiles = Object.entries(files).map(([path, content]) => ({ path, content }));
  const modules = analyzeModuleRelationships(sourceFiles, Object.keys(files), undefined, project);
  return detectExternalServices(sourceFiles, modules, project);
}

test("reports grounded SDK operations and keeps library/tooling categories distinct", () => {
  assert.deepEqual(detect({
    "src/services.ts": `
      import { createClient } from "@supabase/supabase-js";
      import Stripe from "stripe";
      import axios from "axios";
      import { PrismaClient } from "@prisma/client";
      import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
      const supabase = createClient("url", "key");
      supabase.from("users").select();
      supabase.from("users").insert({});
      const stripe = new Stripe("key");
      stripe.checkout.sessions.create({});
      stripe.customers.list();
      const http = axios.create();
      http.post("/users");
      const prisma = new PrismaClient();
      prisma.user.findMany();
      const s3 = new S3Client({});
      s3.send(new PutObjectCommand({}));
    `,
  }).map(({ name, category, operations }) => ({ name, category, operations })), [
    { name: "Supabase", category: "External Service", operations: ["INSERT", "SELECT"] },
    { name: "Stripe", category: "External Service", operations: ["GET", "POST"] },
    { name: "Axios", category: "HTTP Client", operations: ["POST"] },
    { name: "AWS SDK", category: "External Service", operations: ["PutObject"] },
    { name: "Prisma", category: "Database Tooling", operations: ["findMany"] },
  ]);
});

test("does not infer operations from unrelated methods or dynamic HTTP options", () => {
  assert.deepEqual(detect({
    "src/client.ts": `
      import { createClient } from "@supabase/supabase-js";
      export const db = createClient("url", "key");
    `,
    "src/use.ts": `
      import { db } from "./client";
      db.from("users").update({});
      const other = { delete() {}, post() {} };
      other.delete();
      other.post();
      fetch("/api/items", { method: "POST" });
      fetch("https://example.com/items", options);
    `,
  }).map(({ name, operations, filePaths }) => ({ name, operations, filePaths })), [
    { name: "Supabase", operations: ["UPDATE"], filePaths: ["src/client.ts", "src/use.ts"] },
    { name: "Fetch API", operations: [], filePaths: ["src/use.ts"] },
  ]);
});

test("detects Firebase functions, literal HTTP methods, and no local fetch lookalikes", () => {
  assert.deepEqual(detect({
    "src/api.ts": `
      import { getDocs, deleteDoc } from "firebase/firestore";
      import axios from "axios";
      getDocs(collection);
      deleteDoc(reference);
      axios({ url: "/items", method: "PUT" });
      fetch("https://example.com/items", { method: "PATCH" });
      function local(fetch) { fetch("not an HTTP request"); }
    `,
  }).map(({ name, operations }) => ({ name, operations })), [
    { name: "Firebase", operations: ["deleteDoc", "getDocs"] },
    { name: "Axios", operations: ["PUT"] },
    { name: "Fetch API", operations: ["PATCH"] },
  ]);
});

test("follows Aruna-style exported Supabase factories without counting internal fetch", () => {
  assert.deepEqual(detect({
    "src/app/api/products/route.ts": `
      import { getSupabase } from "@/lib/supabase";
      export async function GET() {
        const supabase = getSupabase();
        supabase.from("products").select();
      }
    `,
    "src/app/api/newsletter/route.ts": `
      import { getSupabase } from "@/lib/supabase";
      export async function POST() {
        const supabase = getSupabase();
        supabase.from("newsletter_subs").insert([{ email: "a@example.com" }]);
        fetch("/api/newsletter", { method: "POST" });
      }
    `,
    "src/lib/supabase.ts": `
      import { createClient } from "@supabase/supabase-js";
      export function getSupabase() { return createClient("url", "key"); }
    `,
  }).map(({ name, operations, filePaths }) => ({ name, operations, filePaths })), [
    {
      name: "Supabase",
      operations: ["INSERT", "SELECT"],
      filePaths: [
        "src/app/api/newsletter/route.ts",
        "src/app/api/products/route.ts",
        "src/lib/supabase.ts",
      ],
    },
  ]);
});
