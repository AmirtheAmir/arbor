# Arbor Flow

How Arbor turns a public GitHub repository into an architecture graph.

## 1. Application Overview

- **Purpose & core functionality:** Show repository information, technologies, entry points and file dependencies.
- **Technology stack:** Next.js, React, TypeScript, Tailwind CSS, GSAP, ts-morph, React Flow and ELK.js; deployed on Vercel.
- **System architecture:** The browser loads metadata and renders the graph. A Node.js API downloads source text and runs analysis in a worker. UI components follow atoms, molecules and organisms.

## 2. Repository Input

- **GitHub URL validation:** Accepts a GitHub owner/repository address. The input supplies `https://`; credentials, custom ports and extra path segments are rejected.
- **Repository metadata retrieval:** Reads name, owner, default branch and visibility from GitHub.
- **Repository tree retrieval:** Loads the recursive tree and rejects truncated responses or more than 10,000 entries.
- **Request validation & security:** Checks streamed body size, repository fields, tree items and admission limits before archive work.

## 3. Repository Processing

- **Archive download:** Streams one public branch archive from GitHub's codeload host.
- **Archive extraction:** Reads tar entries in memory and retains selected text plus root `tsconfig.json` or `jsconfig.json` for aliases.
- **File selection & resource limits:** Selects up to 1,000 JS/TS, CSS/SCSS/Sass/Less and SVG/HTML/XHTML paths. Binary assets are skipped during extraction but can appear in the graph.
- **Source file preparation:** Decodes retained text, verifies selected paths were found and sends files to an isolated analysis worker.

## 4. Repository Analysis

- **AST parsing (ts-morph):** Parses JS/TS once in an in-memory project. Repository code is never executed.
- **Semantic file classification:** Uses syntax, bound symbols, formats and path conventions to assign file responsibilities.
- **Technology stack detection:** Separately matches root `package.json` dependencies and devDependencies against the registry. Returns names, categories, matching packages, dependency types and direct confidence.
- **Entry point detection:** Finds Next.js pages, API routes and app shells, plus React bootstrap files with matching import evidence.
- **Module dependency analysis:** Resolves static imports and re-exports using repository paths and aliases.
- **Resource relationship analysis:** Finds literal dynamic imports, stylesheet dependencies and asset references in code, CSS and markup.
- **API endpoint detection:** Derives routes from Next.js App Router and Pages Router conventions. Arbitrary backend framework endpoints are not enumerated.
- **Database & external service detection:** Tracks supported imports and calls for Supabase, Firebase, Stripe, AWS SDK, Prisma, Axios and Fetch. Prisma alone does not identify a database provider.

## 5. Graph Construction

- **Graph node generation:** Creates one node per unique classified file path.
- **Graph edge generation:** Adds directed edges for resolved internal relationships.
- **Contextual categorization:** Labels files as UI, Routing, Application Logic, Business Logic, Data, API & Integration, Background Processing, Configuration, Testing, Assets, Content or Other.
- **Dependency grouping:** Draws one connection per ordered file pair, retaining relationship IDs and import, export or asset labels.
- **Graph layout (ELK.js):** Arranges dependency columns on a grid, with a vertical fallback if layout fails.

## 6. Graph Visualization

- **React Flow rendering:** Displays file nodes and orthogonal connections in the browser.
- **Node interactions:** Clicking a node selects it and centers the view. Nodes have fixed positions.
- **Expand & collapse behavior:** Entry-point details expand and collapse in the overview. Graph branches remain visible.
- **Dependency highlighting:** Selection highlights immediate neighbors and links; clicking the background clears selection.
- **Viewport navigation:** Drag the canvas to pan; scroll or pinch to zoom. The viewport fits when its container changes size.

## 7. API Architecture

- **API routes:** `POST /api/analyze-modules`.
- **Request structure:** `repository` contains `owner`, `name` and `defaultBranch`; `tree` contains `sha` and `items`.
- **Response structure:** Imports, exports, relationships, file classification, entry points and external services. With `Accept: application/x-ndjson`, progress records precede a result or error.
- **Server-side processing:** The route validates input and downloads text; `src/server/analysis/` manages worker analysis.
- **Error handling:** Early failures use HTTP statuses. Failures after streaming starts use error records containing a status.

## 8. Security & Resource Management

| Control | Limit or behavior |
| --- | --- |
| Input validation | 2 MiB streamed JSON; 10,000 total tree entries, including assets and directories |
| Rate limiting | 3 attempts per rolling minute per IP, including invalid and overlapping requests |
| Concurrency control | 1 active request per IP; 2 per server instance |
| File limits | 1,000 selected text paths; 2 MiB per retained file |
| Archive limits | 32 MiB compressed; 128 MiB uncompressed; 24 MiB retained text |
| Archive entries | 10,000 tar entries, counted separately from tree entries |
| Memory | In-memory extraction; worker V8 old-generation heap limited to 256 MiB |
| Execution timeouts | Upload: 10 s; archive: 120 s total / 30 s idle; worker: 30 s; request: 180 s |
| Request cancellation | Aborts stop downloads and terminate workers before releasing capacity |

Rate and concurrency limits are per instance and reset on restart. Vercel supplies the trusted client IP; local requests share one bucket. Archive deadlines can be configured with `ARBOR_ARCHIVE_TIMEOUT_MS` and `ARBOR_ARCHIVE_IDLE_TIMEOUT_MS`, using integer milliseconds from 1,000 to 600,000.

**Error & recovery paths:** Invalid input returns 400; upload timeout 408; size/count limits 413; admission limits 429 with `Retry-After`; cancellation 499; upstream/analysis failures 502; IP-table capacity 503; processing timeout 504. Supplemental analysis failures preserve the initial overview and file classification. Buffers, workers and admission slots are cleaned up.
