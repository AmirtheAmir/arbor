import assert from "node:assert/strict";
import test from "node:test";
import { Project } from "ts-morph";
import { analyzeModuleRelationships, createRepositoryReferenceResolver, relationshipKindForImport } from "../src/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships.ts";
import { analyzeResourceRelationships, deduplicateRelationships, isRepositoryAnalysisTextFile } from "../src/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships.ts";
import { RepositoryArchiveExtractor, RepositoryArchiveLimitError } from "../src/components/organisms/RepositoryInput/github/extractRepositoryArchive.ts";

function analyze(files, extraPaths = [], config) {
  const paths = [...new Set([...files.map((file) => file.path), ...extraPaths])];
  const project = new Project({ useInMemoryFileSystem: true, skipLoadingLibFiles: true, compilerOptions: { allowJs: true } });
  const result = analyzeModuleRelationships(files, paths, config, project);
  const asts = project.getSourceFiles().map((source) => source.compilerNode);
  const resources = analyzeResourceRelationships(files, paths, project,
    createRepositoryReferenceResolver(new Set(paths), config), relationshipKindForImport);
  result.relationships = deduplicateRelationships([...result.relationships, ...resources]);
  assert.ok(project.getSourceFiles().every((source, index) => source.compilerNode === asts[index]));
  return result;
}

function edge(from, to, kind, moduleSpecifier) { return { from, to, kind, moduleSpecifier }; }

test("JS imports, dynamic imports, JSX resources, URL constructors and JSON keep their original references", () => {
  const path = "src/ui/page.tsx";
  const result = analyze([{ path, content: `
    import './site.scss'; import logo from '@assets/logo.svg?url'; import data from './data.json';
    import { Button } from './Button'; import './Button';
    export { Button, Label } from './Button';
    const lazy = import('./Button'); const data2 = require('./data.json');
    const icon = new URL('../assets/icon.svg#mark', import.meta.url);
    fetch('./data.json');
    export default function Page() { return <>
      <img src='/hero.webp' srcSet='/hero.webp 1x, /hero2.webp 2x'/>
      <link rel='stylesheet' href='./theme.css'/>
      <div style={{backgroundImage: "url('../assets/logo.svg')"}}/>
    </>; }
    const dynamic = import(name); const ignored = new URL('./absent.png', import.meta.url);
    function custom(require, URL, fetch) { require('./shadow.json'); new URL('./shadow.json', import.meta.url); fetch('./shadow.json'); }
  ` }], ["src/ui/site.scss", "src/assets/logo.svg", "src/assets/icon.svg", "src/ui/data.json", "src/ui/Button.tsx",
    "src/ui/theme.css", "public/hero.webp", "public/hero2.webp", "src/ui/shadow.json"], {
    path: "tsconfig.json", content: JSON.stringify({ compilerOptions: { paths: { "@assets/*": ["src/assets/*"] } } }),
  });
  assert.deepEqual(result.relationships, [
    edge(path, "src/ui/site.scss", "stylesheet-import", "./site.scss"),
    edge(path, "src/assets/logo.svg", "asset-reference", "@assets/logo.svg?url"),
    edge(path, "src/ui/data.json", "asset-reference", "./data.json"),
    edge(path, "src/ui/Button.tsx", "import", "./Button"),
    edge(path, "src/ui/Button.tsx", "re-export", "./Button"),
    edge(path, "src/assets/icon.svg", "asset-reference", "../assets/icon.svg#mark"),
    edge(path, "public/hero.webp", "asset-reference", "/hero.webp"),
    edge(path, "public/hero2.webp", "asset-reference", "/hero2.webp"),
    edge(path, "src/ui/theme.css", "stylesheet-import", "./theme.css"),
    edge(path, "src/assets/logo.svg", "asset-reference", "../assets/logo.svg"),
  ]);
  assert.equal(result.imports[0].resolvedPath, "src/ui/site.scss");
  assert.equal(result.exports.filter((item) => item.kind === "re-export").length, 2);
});

test("stylesheet imports, Sass partials, compositions, URLs and escaped paths resolve without binaries", () => {
  const path = "src/styles/theme.scss";
  const result = analyze([{ path, content: String.raw`
    @use './tokens'; @forward '@styles/mixins'; @import url('./base.css') screen;
    @import './print', './colors'; @use 'sass:math'; @import 'https://example.com/site.css';
    @import '~pkg/theme';
    .card { composes: card from './other.module.css';
      background: url('../images/bg.webp?version=1#image');
      src: url('../fonts/type.woff2') format('woff2');
      mask: url('../icons/sprite.svg#mark');
      border-image: url('../images/logo\2e svg');
      content: "url('../images/fake.png')";
      color: url('#local'); background-image: url('data:image/png;base64,abc');
    }
    @value color from './values.css';
    /* @import './fake.css'; url('../images/fake.png') */
  ` }], ["src/styles/_tokens.scss", "src/styles/_mixins.scss", "src/styles/base.css", "src/styles/print.scss",
    "src/styles/colors.scss", "src/styles/other.module.css", "src/styles/values.css", "src/images/bg.webp",
    "src/fonts/type.woff2", "src/icons/sprite.svg", "src/images/logo.svg", "src/images/fake.png", "src/styles/fake.css", "src/styles/pkg/theme.scss"], {
    path: "tsconfig.json", content: JSON.stringify({ compilerOptions: { paths: { "@styles/*": ["src/styles/*"] } } }),
  });
  assert.deepEqual(result.relationships, [
    edge(path, "src/styles/_tokens.scss", "stylesheet-import", "./tokens"),
    edge(path, "src/styles/_mixins.scss", "stylesheet-import", "@styles/mixins"),
    edge(path, "src/styles/base.css", "stylesheet-import", "./base.css"),
    edge(path, "src/styles/print.scss", "stylesheet-import", "./print"),
    edge(path, "src/styles/colors.scss", "stylesheet-import", "./colors"),
    edge(path, "src/styles/other.module.css", "stylesheet-import", "./other.module.css"),
    edge(path, "src/images/bg.webp", "asset-reference", "../images/bg.webp?version=1#image"),
    edge(path, "src/fonts/type.woff2", "asset-reference", "../fonts/type.woff2"),
    edge(path, "src/icons/sprite.svg", "asset-reference", "../icons/sprite.svg#mark"),
    edge(path, "src/images/logo.svg", "asset-reference", String.raw`../images/logo\2e svg`),
    edge(path, "src/styles/values.css", "stylesheet-import", "./values.css"),
  ]);
});

test("SVG and HTML resource attributes ignore comments, internal fragments and script strings", () => {
  const result = analyze([
    { path: "public/icons/logo.svg", content: `<svg>
      <use href='./sprite.svg#logo'/><image xlink:href='../images/hero.webp'/>
      <g filter="url('./filters.svg?v=1&amp;k=2#shadow')" fill='url(#paint)'/>
      <style>@import './svg.css'; .a{cursor:url('../images/cursor.png'),auto}</style>
      <script href='./icon.js'/><image href='../images/after.webp'/>
      <!-- <image href='./fake.svg'/> -->
    </svg>` },
    { path: "public/index.html", content: `<html><link href='./main.css' rel='stylesheet'>
      <link rel='preload' href='./fonts/type.woff2'><script src='./main.js'></script>
      <script>const example = "<img src='./fake.png'>";</script>
      <img src='./images/hero.webp?v=1&amp;size=2' srcset='./images/hero.webp 1x, ./images/large.webp 2x'>
      <object data='./icons/logo.svg#logo'></object><iframe src='./frame.html'></iframe>
      <!-- <img src='./fake.png'> --></html>` },
  ], ["public/icons/sprite.svg", "public/images/hero.webp", "public/icons/filters.svg", "public/icons/svg.css",
    "public/images/cursor.png", "public/icons/icon.js", "public/images/after.webp", "public/icons/fake.svg",
    "public/main.css", "public/main.js", "public/fonts/type.woff2", "public/images/large.webp", "public/frame.html", "public/fake.png"]);
  assert.equal(result.relationships.length, 15);
  assert.ok(!result.relationships.some((item) => item.to.includes("fake")));
  assert.ok(result.relationships.some((item) => item.moduleSpecifier === "./images/hero.webp?v=1&amp;size=2" && item.to === "public/images/hero.webp"));
  assert.ok(result.relationships.some((item) => item.to === "public/images/after.webp"));
  assert.ok(result.relationships.some((item) => item.moduleSpecifier === "./filters.svg?v=1&amp;k=2#shadow"));
  assert.ok(result.relationships.some((item) => item.to === "public/main.js" && item.kind === "asset-reference"));
  assert.ok(result.relationships.some((item) => item.to === "public/main.css" && item.kind === "stylesheet-import"));
});

test("base URLs, unknown references and ambiguous extension/alias candidates stay conservative", () => {
  const paths = ["src/thing.ts", "src/thing.tsx", "src/components/Card.tsx", "lib/Card.tsx", "src/exact.ts",
    "src/styles/_theme.scss", "src/styles/theme.css", "public/assets/a.png", "public/a.png", "a.png"];
  const result = analyze([
    { path: "src/main.ts", content: `import './thing'; import Card from '@ui/Card'; import './exact.ts';
      import './missing'; import 'external'; import '../../escape';
      export { exact } from './exact.ts'; const resource = new URL('./exact.ts', import.meta.url);` },
    { path: "src/styles/main.scss", content: "@use './theme';" },
    { path: "public/local.html", content: "<base href='./assets/'><img src='a.png'>" },
    { path: "public/remote.html", content: "<base href='https://example.com/'><img src='a.png'><img src='/a.png'>" },
    { path: "public/ambiguous.html", content: "<img src='/a.png'>" },
    { path: "public/base.svg", content: "<svg xml:base='./assets/'><image href='a.png'/></svg>" },
  ], paths, { path: "tsconfig.json", content: JSON.stringify({ compilerOptions: { paths: { "@ui/*": ["src/components/*", "lib/*"] } } }) });
  assert.deepEqual(result.relationships, [
    edge("src/main.ts", "src/exact.ts", "import", "./exact.ts"),
    edge("src/main.ts", "src/exact.ts", "re-export", "./exact.ts"),
    edge("src/main.ts", "src/exact.ts", "asset-reference", "./exact.ts"),
    edge("public/local.html", "public/assets/a.png", "asset-reference", "a.png"),
  ]);
  assert.equal(result.imports.find((item) => item.moduleSpecifier === "./thing").resolvedPath, null);
  assert.equal(result.imports.find((item) => item.moduleSpecifier === "@ui/Card").resolvedPath, null);
  const orphan = analyzeModuleRelationships([{ path: "ghost.ts", content: "import './src/exact.ts';" }], paths);
  assert.deepEqual(orphan.relationships, []);
});

test("a stylesheet import and an ordinary resource URL remain distinct relationship kinds", () => {
  const result = analyze([
    { path: "src/page.tsx", content: `import './theme.css';
      const url = new URL('./theme.css', import.meta.url);
      export default function Page(){ return <><link rel='stylesheet' href='./theme.css'/><a href='./theme.css'>Source</a></>; }` },
    { path: "public/index.html", content: "<link rel='stylesheet' href='./theme.css'><a href='./theme.css'>Source</a>" },
  ], ["src/theme.css", "public/theme.css"]);
  assert.deepEqual(result.relationships, [
    edge("src/page.tsx", "src/theme.css", "stylesheet-import", "./theme.css"),
    edge("src/page.tsx", "src/theme.css", "asset-reference", "./theme.css"),
    edge("public/index.html", "public/theme.css", "stylesheet-import", "./theme.css"),
    edge("public/index.html", "public/theme.css", "asset-reference", "./theme.css"),
  ]);
});

function tarEntry(path, content) {
  const data = Buffer.from(content);
  const header = Buffer.alloc(512);
  header.write(path, 0, 100); header.write(`${data.length.toString(8).padStart(11, "0")}\0`, 124, 12); header.write("0", 156);
  return Buffer.concat([header, data, Buffer.alloc((512 - data.length % 512) % 512)]);
}

test("malformed CSS URL tokens are consumed once and do not invent nested references", () => {
  const path = "theme.css";
  const result = analyze([{ path, content: `
    a { background: url(bad(url('./fake.png'))); mask: url('./real.svg'); }
    b { background: url('missing-close.png' ; background: url('./after.png'); }
    @import url(bad(url('./fake.css')));
    @import './real.css';
    c { background: url(url(url(
  ` }], ["fake.png", "real.svg", "after.png", "fake.css", "real.css"]);
  assert.deepEqual(result.relationships, [
    edge(path, "real.svg", "asset-reference", "./real.svg"),
    edge(path, "after.png", "asset-reference", "./after.png"),
    edge(path, "real.css", "stylesheet-import", "./real.css"),
  ]);
});

test("one bounded archive stream retains CSS/SVG/HTML text and skips referenced binaries", () => {
  const files = [
    ["src/page.tsx", "import './main.css';"], ["src/main.css", "a{background:url('../public/a.png')}"],
    ["public/icon.svg", "<svg/>"], ["public/index.html", "<img src='a.png'>"],
    ["public/a.png", Buffer.alloc(700)], ["public/font.woff2", Buffer.alloc(700)],
  ];
  const selected = new Set(files.filter(([path]) => isRepositoryAnalysisTextFile(path)).map(([path]) => path));
  const limits = { maxUncompressedBytes: 32 * 1024, maxExtractedBytes: 1024, maxFileBytes: 512, maxEntries: 20 };
  const extractor = new RepositoryArchiveExtractor(selected, limits);
  const archive = Buffer.concat([...files.map(([path, content]) => tarEntry(`repo/${path}`, content)), Buffer.alloc(1024)]);
  for (let offset = 0; offset < archive.length; offset += 19) extractor.write(archive.subarray(offset, offset + 19));
  assert.deepEqual(extractor.finish().sourceFiles.map((file) => file.path), [...selected]);
  assert.equal(selected.has("public/a.png"), false);
  const bounded = new RepositoryArchiveExtractor(new Set(["big.svg"]), { ...limits, maxFileBytes: 3 });
  assert.throws(() => bounded.write(Buffer.concat([tarEntry("repo/big.svg", "<svg/>"), Buffer.alloc(1024)])), RepositoryArchiveLimitError);
});
