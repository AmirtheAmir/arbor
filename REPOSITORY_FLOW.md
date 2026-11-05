# Repository flow

This guide maps the current files and follows repository loading, analysis, and graph construction. Paths below start at the `arbor/` folder.

## File organization

Each molecule and organism has a folder named after its component. Its TSX file and any existing CSS module live together. Components styled only with utility classes do not need an empty CSS module. Atom files remain in `src/components/atoms/`.

```text
src/components/
  atoms/
  molecules/
    RepositoryInputField/
      RepositoryInputField.tsx
      RepositoryInputField.module.css
    ...one folder per remaining molecule
  organisms/
    RepositoryInput/
      RepositoryInput.tsx
      RepositoryInput.module.css
      github/
    RepositoryDetail/
      RepositoryDetail.tsx
      RepositoryDetail.module.css
      analysis/
    RepositoryGraph/
      RepositoryGraph.tsx
      analysis/
      visualization/
    ...one folder per remaining organism
```

Helpers live under the organism responsible for their result:

| Organism folder | Helper folders and responsibilities |
| --- | --- |
| `src/components/organisms/RepositoryInput/` | `github/`: repository details, tree, file and archive fetching, archive extraction, and the loading coordinator. |
| `src/components/organisms/RepositoryDetail/` | `analysis/`: technology, entry-point, and external-service detection for the details section. |
| `src/components/organisms/RepositoryGraph/` | `analysis/`: classification, source evidence, module relationships, and resource relationships. `visualization/`: file graph construction and layout. |

Shared consumers import helpers directly from their owning folder. The loader uses graph classification and detail technology detection, and the API route uses helpers from all three organisms. Server-only archive and AST helpers remain separate TS modules imported directly by the API route. Shared data contracts remain in `src/types/`.

## The short version

1. `loadRepository.ts` loads repository details and the file tree, creates an initial file classification, and detects technologies from the root `package.json` when present.
2. `/api/analyze-modules` downloads one public repository archive and retains selected code, stylesheet, and markup text in server memory.
3. The server analyzes module and resource relationships, reuses the parsed code for source-based classification, and detects entry points and external services.
4. The loader replaces the initial classification with the server result and stores the detected relationships, entry points, and services.
5. The overview and React Flow graph render the loaded result. Every file node is shown together, with numbered category-only cards and labeled, directed connections.

```mermaid
flowchart TD
    Page["app/page.tsx"] --> Controller["organisms/RepositoryInput/RepositoryInput.tsx"]
    Controller --> Field["molecules/RepositoryInputField/RepositoryInputField.tsx"]
    Field --> Button["atoms/VisualizeButton.tsx"]
    Controller --> Loader["components/organisms/RepositoryInput/github/loadRepository.ts"]
    Loader --> GitHub["components/organisms/RepositoryInput/github/fetchRepository.ts"]
    GitHub --> API["GitHub API"]
    Loader --> Tree["components/organisms/RepositoryInput/github/fetchRepositoryTree.ts"]
    Tree --> API
    Loader --> File["components/organisms/RepositoryInput/github/fetchRepositoryFile.ts"]
    File --> API
    Loader --> Detection["components/organisms/RepositoryDetail/analysis/detectTechStack.ts"]
    Loader --> Classification["components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts"]
    Loader --> Route["app/api/analyze-modules/route.ts"]
    Route --> Archive["components/organisms/RepositoryInput/github/fetchRepositoryArchive.ts"]
    Archive --> PublicArchive["GitHub public archive"]
    Archive --> Extraction["components/organisms/RepositoryInput/github/extractRepositoryArchive.ts"]
    Route --> Modules["components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships.ts"]
    Route --> Resources["components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships.ts"]
    Route --> Evidence["components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence.ts"]
    Evidence --> Classification
    Route --> Classification
    Route --> EntryPoints["components/organisms/RepositoryDetail/analysis/detectEntryPoints.ts"]
    Route --> Services["components/organisms/RepositoryDetail/analysis/detectExternalServices.ts"]
    Controller --> Loading["molecules/LoadingBar/LoadingBar.tsx"]
    Loading --> Percentage["atoms/LoadingPercentage.tsx"]
    Loading --> Segments["atoms/LoadingBarSegment.tsx"]
    Controller --> Overview["organisms/RepositoryOverview/RepositoryOverview.tsx"]
    Controller --> Graph["organisms/RepositoryGraph/RepositoryGraph.tsx"]
    Graph --> Builder["components/organisms/RepositoryGraph/visualization/buildGraph.ts"]
    Graph --> LayoutGraph["components/organisms/RepositoryGraph/visualization/layoutGraph.ts"]
    Graph --> FileNode["molecules/FileGraphNode/FileGraphNode.tsx"]
    Graph --> EdgeView["molecules/RepositoryGraphEdge/RepositoryGraphEdge.tsx"]
    Overview --> Information["organisms/RepositoryInformation/RepositoryInformation.tsx"]
    Overview --> Detail["organisms/RepositoryDetail/RepositoryDetail.tsx"]
    Detail --> EntryView["molecules/OverviewEntryPoints/OverviewEntryPoints.tsx"]
    Detail --> ServiceView["molecules/OverviewExternalServices/OverviewExternalServices.tsx"]
```

## Where each file is and what it does

| File | Job | What the user sees |
| --- | --- | --- |
| [`src/app/layout.tsx`](src/app/layout.tsx) | Sets up the page, Rajdhani font, and Material Icons stylesheet. | The shared font and icons. |
| [`src/app/globals.css`](src/app/globals.css) | Defines the colors and `font-h1`, `font-h7`, and `font-h8` text styles and loads React Flow's stylesheet. | The overall colors, typography, and graph interactions. |
| [`src/app/page.tsx`](src/app/page.tsx) | Adds the page background and places `RepositoryInput` on the page. | The repository area on the light background. |
| [`src/components/organisms/RepositoryInput/RepositoryInput.tsx`](src/components/organisms/RepositoryInput/RepositoryInput.tsx) | Holds one status-driven state: idle, loading, success, or error. Handles the form, completed-stage progress, and graph-readiness switch from loading to overview. | The input area, then the loading bar or overview below it. |
| [`src/components/molecules/RepositoryInputField/RepositoryInputField.tsx`](src/components/molecules/RepositoryInputField/RepositoryInputField.tsx) | Combines the fixed `https://` prefix, editable URL suffix, and button. It removes a pasted or typed protocol prefix. | The GitHub URL box and button. |
| [`src/components/molecules/RepositoryInputField/RepositoryInputField.module.css`](src/components/molecules/RepositoryInputField/RepositoryInputField.module.css) | Styles the input and browser autofill text. | The input text color and autofill appearance. |
| [`src/components/atoms/VisualizeButton.tsx`](src/components/atoms/VisualizeButton.tsx) | Shows **Visualize**, **Loading**, or **Clear** based on the state it receives. Clear calls the callback passed down from `RepositoryInput`. | The button label and clear icon. |
| [`src/components/molecules/LoadingBar/LoadingBar.tsx`](src/components/molecules/LoadingBar/LoadingBar.tsx) | Turns the progress number into 23 bar states and combines the number with the bars. | The percentage and row of bars. |
| [`src/components/atoms/LoadingPercentage.tsx`](src/components/atoms/LoadingPercentage.tsx) | Displays the current percentage in a 35 px wide, left aligned space using `font-h8`. | `0%`, `5%`, and so on up to `100%`. |
| [`src/components/atoms/LoadingBarSegment.tsx`](src/components/atoms/LoadingBarSegment.tsx) | Draws one 14×28 px bar. An unfilled bar is invisible but still keeps its place. | One red bar when its step is reached. |
| [`src/components/organisms/RepositoryOverview/RepositoryOverview.tsx`](src/components/organisms/RepositoryOverview/RepositoryOverview.tsx) | Arranges repository information and details. | The two bordered overview sections. |
| [`src/components/organisms/RepositoryInformation/RepositoryInformation.tsx`](src/components/organisms/RepositoryInformation/RepositoryInformation.tsx) | Shows owner, name, and branch with a visibility badge. | Three rows in the information section. |
| [`src/components/organisms/RepositoryDetail/RepositoryDetail.tsx`](src/components/organisms/RepositoryDetail/RepositoryDetail.tsx) | Shows tech stack, file and folder counts, entry points, and external services. | Five rows in the details section. |
| [`src/components/atoms/OverviewTitle.tsx`](src/components/atoms/OverviewTitle.tsx) | Displays a small label and a larger value, with an optional badge. | Rows such as Owner, Branch, and Files. |
| [`src/components/atoms/TechStackItem.tsx`](src/components/atoms/TechStackItem.tsx) | Displays one technology and its separator. | A name such as React followed by `|`, except on the last item. |
| [`src/components/molecules/OverviewTechStack/OverviewTechStack.tsx`](src/components/molecules/OverviewTechStack/OverviewTechStack.tsx) | Groups detected technology names. | Tech stack names or `-`. |
| [`src/components/molecules/OverviewEntryPoints/OverviewEntryPoints.tsx`](src/components/molecules/OverviewEntryPoints/OverviewEntryPoints.tsx) | Shows the server-detected entry points and expands a path to show its type and route. | Paths with `arrow_right` or `arrow_drop_down`, metadata when expanded, or `-`. |
| [`src/components/molecules/OverviewExternalServices/OverviewExternalServices.tsx`](src/components/molecules/OverviewExternalServices/OverviewExternalServices.tsx) | Shows detected integration names and operations. | Names with evidence-backed operations, or `-`. |
| [`src/components/molecules/FileGraphNode/FileGraphNode.tsx`](src/components/molecules/FileGraphNode/FileGraphNode.tsx) | Renders a file number, name, and category in a 230 by 46 px card with rigid incoming and outgoing handles. | File nodes in the graph preview. |
| [`src/components/molecules/RepositoryGraphEdge/RepositoryGraphEdge.tsx`](src/components/molecules/RepositoryGraphEdge/RepositoryGraphEdge.tsx) | Renders a sharp orthogonal connection, its arrow, and relationship label. | Import, export, and resource connections with selected-state coloring. |
| [`src/components/organisms/RepositoryGraph/RepositoryGraph.tsx`](src/components/organisms/RepositoryGraph/RepositoryGraph.tsx) | Builds the complete file graph, applies grid positions, and highlights selected files, their direct neighbors, and connecting edges. | A pannable, zoomable graph beside the overview, with draggable file nodes and relationship edges. |
| [`src/components/organisms/RepositoryInput/RepositoryInput.module.css`](src/components/organisms/RepositoryInput/RepositoryInput.module.css) | Animates the overview as it appears. It skips the animation when reduced motion is preferred. | The smooth fade and small upward movement. |
| [`src/components/organisms/RepositoryInput/github/fetchRepository.ts`](src/components/organisms/RepositoryInput/github/fetchRepository.ts) | Checks that the text is a GitHub repository URL, then requests data from the GitHub API and selects the fields the app needs. | Nothing directly; it supplies data for the overview. |
| [`src/components/organisms/RepositoryInput/github/fetchRepositoryTree.ts`](src/components/organisms/RepositoryInput/github/fetchRepositoryTree.ts) | Requests the default branch's recursive Git tree and turns its entries into files and directories. It rejects truncated responses. | The tree supplies file and folder counts and entry points. |
| [`src/components/organisms/RepositoryInput/github/fetchRepositoryFile.ts`](src/components/organisms/RepositoryInput/github/fetchRepositoryFile.ts) | Fetches the root `package.json` by its SHA from GitHub and decodes its Base64 content. | Nothing directly. |
| [`src/components/organisms/RepositoryInput/github/fetchRepositoryArchive.ts`](src/components/organisms/RepositoryInput/github/fetchRepositoryArchive.ts) | Downloads one public `.tar.gz` archive directly from GitHub's codeload host and streams it through bounded decompression in server memory. | Nothing directly. |
| [`src/components/organisms/RepositoryInput/github/extractRepositoryArchive.ts`](src/components/organisms/RepositoryInput/github/extractRepositoryArchive.ts) | Reads tar entries in memory and retains selected code, stylesheet, and SVG/HTML text plus the root TS/JS config. | Nothing directly. |
| [`src/components/organisms/RepositoryDetail/analysis/detectTechStack.ts`](src/components/organisms/RepositoryDetail/analysis/detectTechStack.ts) | Looks at `dependencies` and `devDependencies` in `package.json` for the initial eight technologies. | Supplies the Tech Stack names. |
| [`src/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts`](src/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts) | Classifies each unique file path into one of twelve categories using formats, conventions, and optional source evidence. | Supplies graph categories. |
| [`src/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence.ts`](src/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence.ts) | Reuses parsed JS/TS syntax and bound symbols to identify responsibilities such as rendering, state, database access, and HTTP handling. | Refines file classification. |
| [`src/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships.ts`](src/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships.ts) | Parses static imports, exports, and re-exports; provides shared resolution for code, stylesheets, data, and assets. | Supplies resolved graph relationships. |
| [`src/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships.ts`](src/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships.ts) | Resolves literal dynamic imports, resource references, stylesheet dependencies, and SVG/HTML resources; deduplicates relationships. | Adds stylesheet and asset connections to the graph. |
| [`src/components/organisms/RepositoryGraph/visualization/buildGraph.ts`](src/components/organisms/RepositoryGraph/visualization/buildGraph.ts) | Creates one stable category-only node per classified file path and directed edges for resolved relationships. | Supplies the file graph. |
| [`src/components/organisms/RepositoryGraph/visualization/prepareGraphView.ts`](src/components/organisms/RepositoryGraph/visualization/prepareGraphView.ts) | Prepares shared connection labels, direct-neighbor selection, viewport fitting, and sharp edge paths. | Preserves complete graph visibility and readable selected connections. |
| [`src/components/organisms/RepositoryGraph/visualization/layoutGraph.ts`](src/components/organisms/RepositoryGraph/visualization/layoutGraph.ts) | Uses ELK ordering and an exact grid with 128 px horizontal gaps, 48 px vertical gaps, and a 56 px origin; keeps every file visible. | Keeps file nodes from overlapping in the graph preview. |
| [`src/components/organisms/RepositoryDetail/analysis/detectEntryPoints.ts`](src/components/organisms/RepositoryDetail/analysis/detectEntryPoints.ts) | Combines tree paths, file categories, and module imports to detect Next.js routes and React application starts. | Supplies paths, entry types, and route patterns. |
| [`src/components/organisms/RepositoryDetail/analysis/detectExternalServices.ts`](src/components/organisms/RepositoryDetail/analysis/detectExternalServices.ts) | Reuses the parsed source files to identify SDK and HTTP client integrations and operations supported by source calls. | Supplies service names and operations. |
| [`src/app/api/analyze-modules/route.ts`](src/app/api/analyze-modules/route.ts) | Validates requests, limits concurrency, extracts analysis text, runs shared-project analysis and releases source references. | Supplies refined classification, relationships, entry points, and services. |
| [`src/components/organisms/RepositoryInput/github/repositoryProgress.ts`](src/components/organisms/RepositoryInput/github/repositoryProgress.ts) | Defines seven weighted checkpoints and decodes streamed analysis records across arbitrary network chunks. | Supplies real progress percentages; graph completion remains a UI event. |
| [`src/components/organisms/RepositoryInput/github/loadRepository.ts`](src/components/organisms/RepositoryInput/github/loadRepository.ts) | Reports client loading checkpoints, reads streamed server progress, and merges successful analysis into the initial result. | Supplies the overview and file graph. |
| [`src/types/repository.ts`](src/types/repository.ts) | Describes repository data, categories, source evidence, classifications, analysis results, and loaded state. | Nothing directly; it helps TypeScript check the data. |
| [`src/types/moduleRelationships.ts`](src/types/moduleRelationships.ts) | Describes imports, exports, the shared reference resolver, and import, re-export, stylesheet-import, and asset-reference relationships. | Nothing directly; it helps TypeScript check the data. |

An **atom** is a small piece, such as one bar or one button. A **molecule** combines a few pieces. An **organism** brings them together and handles a larger part of the page.

## Loading and server analysis

`loadRepository.ts` first fetches repository details and the recursive file tree. It creates a classification from file paths and formats, then reads the root `package.json`, when present, for technology detection. It sends the repository and tree to `/api/analyze-modules` for supplemental analysis.

The server runs this sequence:

1. Validate the request and check the concurrent-analysis limit.
2. Select JS/TS, CSS/SCSS/Sass/Less, and SVG/HTML/XHTML paths from the tree. Download one archive when analysis text is needed, retaining those files and a root `tsconfig.json` or `jsconfig.json`.
3. Create one in-memory ts-morph project. `analyzeModuleRelationships.ts` parses JS/TS and resolves static imports and re-exports against the complete repository path list.
4. `analyzeResourceRelationships.ts` reuses that project and the shared resolver to find code, stylesheet, and resource connections. Merge and deduplicate these relationships.
5. `analyzeFileSourceEvidence.ts` inspects the existing JS/TS syntax trees. `classifyRepositoryFiles.ts` uses that evidence to refine the initial classification.
6. Detect entry points from framework paths, categories, and import evidence, and external services from the same parsed code.
7. Return the combined analysis result.
8. Release retained source and config strings and decrement the active-analysis count in `finally`.

On a successful response, the loader replaces its initial classification and adds relationships, entry points, and external services. If supplemental analysis fails, it returns the initial classification with `moduleRelationships: null` and empty entry-point and service lists. Repository loading can still succeed.

## Loading checkpoints

Progress advances when work completes, without a simulated timer or minimum loading delay:

| Completed work | Cumulative progress |
| --- | --- |
| Repository details | 5% |
| File tree and initial classification | 15% |
| Root package manifest and technology detection, when available | 20% |
| Archive download and extraction | 65% |
| Module and resource relationships | 85% |
| Source-based classification, entry points, and services | 95% |
| Graph layout, node initialization, and a paint opportunity | 100% |

The loader requests `application/x-ndjson` from `/api/analyze-modules`. The route streams progress at the three server checkpoints and ends with a result or an error record. Stream errors include their status in the record because HTTP headers have already been sent; ordinary JSON callers retain the existing HTTP status codes. Both formats share the same analysis, concurrency limit, and source cleanup.

The loading bar remains at the latest completed checkpoint while the next stage runs. Missing optional package data completes its stage without a request. If supplemental analysis fails, the existing fallback data proceeds to graph preparation; it does not claim successful archive or relationship analysis. The bar reaches 95% when fallback preparation is complete and 100% only after its graph is ready.

`RepositoryGraph.tsx` prepares the graph while its container remains transparent and measurable. It signals readiness after layout and React Flow node initialization, allowing rendering to settle before the input switches to success and reveals the graph and overview. The existing loading bar styling and atom components are unchanged.

## File classification

Each repository-relative path identifies one file. Classification removes duplicate paths and assigns exactly one category plus a format. Source analysis selects a category directly; there are no primary or secondary roles. Next.js route conventions can still be retained in classification, while graph cards display the filename and category.

| Category | Examples |
| --- | --- |
| UI | UI component, navigation component, UI layout, scoped or global stylesheet |
| Routing | App Router or Pages Router page, root or nested layout, render boundary, metadata |
| Application Logic | React hook, context, provider, store, reducer, utility, server action |
| Business Logic | Domain rule, use case |
| Data | Type contract, database client or schema, validation schema, structured data, persistence adapter |
| API & Integration | HTTP handler, authentication service, HTTP client, request proxy, service or client |
| Background Processing | Worker, scheduled job, event consumer |
| Configuration | Project, container, CI, or deployment configuration |
| Testing | Automated test, end-to-end test, fixture, mock, snapshot, benchmark |
| Assets | Image, SVG, font, audio, video |
| Content | Markdown document, MDX content |
| Other | Vendored file, build output, generated file, unclassified file |

Classification prioritizes generated and test boundaries, exact framework and format conventions, source behavior, specific filename/path hints, and then broad directory hints. Source analysis follows bound symbols and syntax to identify rendering, navigation, hooks, state, authentication, database operations, validation, HTTP handling, workers, and scheduling. Files with syntax errors keep filename/path fallbacks available.

## Module and resource relationships

The shared resolver checks references against the complete file tree, so a relationship can target an asset or data file without reading its contents. It supports relative paths, root TS/JS config aliases and `baseUrl`, the common `@/` convention, root/public resources, extension and index probes, and Sass partials. Ambiguous candidates remain unresolved.

The combined relationship list uses four kinds: `import`, `re-export`, `stylesheet-import`, and `asset-reference`. Each relationship preserves its source path, target path, kind, and original reference. Duplicate combinations of those four values are removed.

Alongside static imports and re-exports, supported evidence includes literal dynamic imports and `require` calls, `new URL(..., import.meta.url)`, local JSON `fetch` calls, JSX resource attributes, stylesheet imports and URLs, CSS Module composition, and SVG/HTML resource attributes. External URLs, fragment-only references, unresolved paths, and references without a confirmed local target do not create file edges. Repository code is inspected without execution, and binary asset contents are not retained.

## File graph

`buildGraph.ts` creates one node per file, with a stable `file:` ID followed by its repository-relative path. Node data contains its path, label, and category. Resolved relationships become directed edges only when both file nodes exist. Local named/default exports remain analysis records; cross-file re-exports create edges labeled `export`.

`layoutGraph.ts` uses ELK to order dependencies left to right, then snaps positions to a fixed grid. Nodes are 230 by 46 px, columns have 128 px clear gaps, rows have 48 px clear gaps, and the first row and column start 56 px from the top and left. Disconnected files and cycles stay visible. Cyclic relationships retain their real direction even when a connection has to return to an earlier column.

`FileGraphNode.tsx` shows a number beside a filename/category wrapper with no gap between those two text lines. The outer padding is 2 px, inner padding is 6 px horizontally and 2 px vertically, and the number-to-text gap is 8 px. Active cards use the giallo background and dark text. The card fills its React Flow wrapper, so `GRAPH_NODE_WIDTH` in `layoutGraph.ts` controls the visible width as well as layout and routing.

`RepositoryGraphEdge.tsx` renders square-cornered orthogonal SVG lines, directional arrows, and `font-h8` labels. Imports and stylesheet imports are labeled `import`, re-exports are labeled `export`, and resource references are labeled `asset`. Connections spanning intermediate columns route through row gaps, with separate routing lanes using a 3 px center pitch for 1 px strokes and a 2 px clear gap. Each connection has its own attachment point; at high-degree nodes, only the final 4 px attachment stubs converge to fit the 46 px card. Routing updates after node dragging, and viewport fitting includes exterior detours. Connections with the same endpoints share a visual line with their distinct labels; analysis keeps the original relationships.

`RepositoryGraph.tsx` renders the entire graph together. Selecting a file activates it, directly connected incoming/outgoing files, and their incident edges. Selected nodes and connections rise above inactive elements, including edge labels. Edges can also be selected directly. Selecting the canvas clears that state and restores default stacking. Selection never expands, collapses, or hides files. Larger graphs fit within the available canvas; small graphs preserve the top-left origin. Panning and zooming remain available.

## Archive bounds and failure behavior

Archive processing runs in server memory. Current limits are 32 MiB compressed, 128 MiB decompressed, 24 MiB retained analysis/config text, 2 MiB per selected file, 1,000 selected analysis files, 10,000 archive entries, a 120-second total download/extraction timeout and a separate 30-second no-progress timeout, and two concurrent analyses per server process.

The analysis route returns `400` for invalid requests, `429` when concurrency is exhausted, `413` for archive limits, `504` for aborts/timeouts, and `502` for other analysis or upstream failures. These supplemental failures preserve the initial repository result. Failures fetching required repository data, an invalid root package manifest, or a truncated tree prevent a successful load; the current UI has no visible error message.


The archive deadlines can be set with server environment variables `ARBOR_ARCHIVE_TIMEOUT_MS` and `ARBOR_ARCHIVE_IDLE_TIMEOUT_MS`. Each accepts integer milliseconds from 1,000 to 600,000; invalid values fall back to the defaults. Download progress resets only the idle deadline. Timeouts report the response/download stage and compressed bytes received, and the API logs those details with the repository name. A slow but progressing archive can therefore continue beyond 30 seconds while stalled downloads still stop promptly.
