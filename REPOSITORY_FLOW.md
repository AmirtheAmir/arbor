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
| `src/components/organisms/RepositoryGraph/` | `analysis/`: classification, source evidence, module relationships, and resource relationships. `visualization/`: file graph construction, contextual projection, and layout. |

Shared consumers import helpers directly from their owning folder. The loader uses graph classification and detail technology detection, and the API route uses helpers from all three organisms. Server-only archive and AST helpers remain separate TS modules imported directly by the API route. Shared data contracts remain in `src/types/`.

## The short version

1. `loadRepository.ts` loads repository details and the file tree, creates an initial file classification, and detects technologies from the root `package.json` when present.
2. `/api/analyze-modules` downloads one public repository archive and retains selected code, stylesheet, and markup text in server memory.
3. The server analyzes module and resource relationships, reuses the parsed code for source-based classification, and detects entry points and external services.
4. The server builds a contextual graph from the classified file graph and returns it with the analysis. The loader replaces the initial classification with the server result.
5. The overview and React Flow graph render the loaded result. The current graph UI uses `buildGraph.ts` and ELK; the contextual graph is available in the loaded data but is not rendered yet.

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
    Route --> ServerGraph["components/organisms/RepositoryGraph/visualization/buildGraph.ts"]
    ServerGraph --> Contextual["components/organisms/RepositoryGraph/visualization/buildContextualGraph.ts"]
    Contextual --> Loaded["LoadedRepository.contextualGraph"]
    Controller --> Loading["molecules/LoadingBar/LoadingBar.tsx"]
    Loading --> Percentage["atoms/LoadingPercentage.tsx"]
    Loading --> Segments["atoms/LoadingBarSegment.tsx"]
    Controller --> Overview["organisms/RepositoryOverview/RepositoryOverview.tsx"]
    Controller --> Graph["organisms/RepositoryGraph/RepositoryGraph.tsx"]
    Graph --> Builder["components/organisms/RepositoryGraph/visualization/buildGraph.ts"]
    Graph --> LayoutGraph["components/organisms/RepositoryGraph/visualization/layoutGraph.ts"]
    Graph --> FileNode["molecules/FileGraphNode/FileGraphNode.tsx"]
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
| [`src/components/organisms/RepositoryInput/RepositoryInput.tsx`](src/components/organisms/RepositoryInput/RepositoryInput.tsx) | Holds one status-driven state: idle, loading, success, or error. Handles the form, progress timer, and switch from loading to overview. | The input area, then the loading bar or overview below it. |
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
| [`src/components/molecules/FileGraphNode/FileGraphNode.tsx`](src/components/molecules/FileGraphNode/FileGraphNode.tsx) | Renders a graph file's name, category, role, and optional route conventions with incoming and outgoing handles; exports the custom node type registry. | File nodes in the graph preview. |
| [`src/components/organisms/RepositoryGraph/RepositoryGraph.tsx`](src/components/organisms/RepositoryGraph/RepositoryGraph.tsx) | Builds the visual graph from loaded classification and module relationships, applies ELK positions, and renders React Flow. | A pannable, zoomable graph beside the overview, with draggable file nodes and relationship edges. |
| [`src/components/organisms/RepositoryInput/RepositoryInput.module.css`](src/components/organisms/RepositoryInput/RepositoryInput.module.css) | Animates the overview as it appears. It skips the animation when reduced motion is preferred. | The smooth fade and small upward movement. |
| [`src/components/organisms/RepositoryInput/github/fetchRepository.ts`](src/components/organisms/RepositoryInput/github/fetchRepository.ts) | Checks that the text is a GitHub repository URL, then requests data from the GitHub API and selects the fields the app needs. | Nothing directly; it supplies data for the overview. |
| [`src/components/organisms/RepositoryInput/github/fetchRepositoryTree.ts`](src/components/organisms/RepositoryInput/github/fetchRepositoryTree.ts) | Requests the default branch's recursive Git tree and turns its entries into files and directories. It rejects truncated responses. | The tree supplies file and folder counts and entry points. |
| [`src/components/organisms/RepositoryInput/github/fetchRepositoryFile.ts`](src/components/organisms/RepositoryInput/github/fetchRepositoryFile.ts) | Fetches the root `package.json` by its SHA from GitHub and decodes its Base64 content. | Nothing directly. |
| [`src/components/organisms/RepositoryInput/github/fetchRepositoryArchive.ts`](src/components/organisms/RepositoryInput/github/fetchRepositoryArchive.ts) | Downloads one public `.tar.gz` archive and streams it through bounded decompression in server memory. | Nothing directly. |
| [`src/components/organisms/RepositoryInput/github/extractRepositoryArchive.ts`](src/components/organisms/RepositoryInput/github/extractRepositoryArchive.ts) | Reads tar entries in memory and retains selected code, stylesheet, and SVG/HTML text plus the root TS/JS config. | Nothing directly. |
| [`src/components/organisms/RepositoryDetail/analysis/detectTechStack.ts`](src/components/organisms/RepositoryDetail/analysis/detectTechStack.ts) | Looks at `dependencies` and `devDependencies` in `package.json` for the initial eight technologies. | Supplies the Tech Stack names. |
| [`src/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts`](src/components/organisms/RepositoryGraph/analysis/classifyRepositoryFiles.ts) | Classifies each unique file path into one of twelve categories, with a primary role, format, optional secondary roles, and route conventions. Uses source evidence when available. | Supplies graph categories and roles. |
| [`src/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence.ts`](src/components/organisms/RepositoryGraph/analysis/analyzeFileSourceEvidence.ts) | Reuses parsed JS/TS syntax and bound symbols to identify responsibilities such as rendering, state, database access, and HTTP handling. | Refines file classification. |
| [`src/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships.ts`](src/components/organisms/RepositoryGraph/analysis/analyzeModuleRelationships.ts) | Parses static imports, exports, and re-exports; provides shared resolution for code, stylesheets, data, and assets. | Supplies resolved graph relationships. |
| [`src/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships.ts`](src/components/organisms/RepositoryGraph/analysis/analyzeResourceRelationships.ts) | Resolves literal dynamic imports, resource references, stylesheet dependencies, and SVG/HTML resources; deduplicates relationships. | Adds stylesheet and asset connections to the graph. |
| [`src/components/organisms/RepositoryGraph/visualization/buildGraph.ts`](src/components/organisms/RepositoryGraph/visualization/buildGraph.ts) | Creates one stable node per classified file path, chooses node types by role, and creates edges for resolved relationships. | Supplies the file graph. |
| [`src/components/organisms/RepositoryGraph/visualization/buildContextualGraph.ts`](src/components/organisms/RepositoryGraph/visualization/buildContextualGraph.ts) | Projects the file graph into categories scoped to a file and direction, retaining canonical files and relationship provenance. | Available in analysis data; not connected to the current graph UI. |
| [`src/components/organisms/RepositoryGraph/visualization/layoutGraph.ts`](src/components/organisms/RepositoryGraph/visualization/layoutGraph.ts) | Positions graph nodes with ELK's left-to-right layered layout and falls back to separated positions if layout fails. | Keeps file nodes from overlapping in the graph preview. |
| [`src/components/organisms/RepositoryDetail/analysis/detectEntryPoints.ts`](src/components/organisms/RepositoryDetail/analysis/detectEntryPoints.ts) | Combines tree paths, file categories, and module imports to detect Next.js routes and React application starts. | Supplies paths, entry types, and route patterns. |
| [`src/components/organisms/RepositoryDetail/analysis/detectExternalServices.ts`](src/components/organisms/RepositoryDetail/analysis/detectExternalServices.ts) | Reuses the parsed source files to identify SDK and HTTP client integrations and operations supported by source calls. | Supplies service names and operations. |
| [`src/app/api/analyze-modules/route.ts`](src/app/api/analyze-modules/route.ts) | Validates requests, limits concurrency, extracts analysis text, runs shared-project analysis, builds the contextual graph, and releases source references. | Supplies refined classification, relationships, entry points, and services. |
| [`src/components/organisms/RepositoryInput/github/loadRepository.ts`](src/components/organisms/RepositoryInput/github/loadRepository.ts) | Coordinates loading and merges successful server analysis into the initial result, including the contextual graph. | Supplies the overview and file graph. |
| [`src/types/repository.ts`](src/types/repository.ts) | Describes repository data, category-specific roles, source evidence, classifications, analysis results, and loaded state. | Nothing directly; it helps TypeScript check the data. |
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
6. Detect entry points from framework roles and import evidence, and external services from the same parsed code.
7. Run `buildGraph.ts`, then `buildContextualGraph.ts`, and return the combined analysis result.
8. Release retained source and config strings and decrement the active-analysis count in `finally`.

On a successful response, the loader replaces its initial classification and adds relationships, entry points, external services, and the contextual graph. If supplemental analysis fails, it returns the initial classification with `moduleRelationships: null`, `contextualGraph: null`, and empty entry-point and service lists. Repository loading can still succeed.

## File classification

Each repository-relative path identifies one file. Classification removes duplicate paths and assigns exactly one primary category and role, plus a format. Additional source-backed responsibilities appear in `secondaryRoles`; they do not increase category counts. Next.js route conventions can also be attached to a file.

| Category | Example roles |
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

Classification prioritizes generated and test boundaries, exact framework and format conventions, source behavior, specific filename/path hints, and then broad directory hints. Source analysis follows bound symbols and syntax to identify rendering, navigation, hooks, state, authentication, database operations, validation, HTTP handling, workers, and scheduling. Mixed responsibilities retain secondary roles. Files with syntax errors keep filename/path fallbacks available.

## Module and resource relationships

The shared resolver checks references against the complete file tree, so a relationship can target an asset or data file without reading its contents. It supports relative paths, root TS/JS config aliases and `baseUrl`, the common `@/` convention, root/public resources, extension and index probes, and Sass partials. Ambiguous candidates remain unresolved.

The combined relationship list uses four kinds: `import`, `re-export`, `stylesheet-import`, and `asset-reference`. Each relationship preserves its source path, target path, kind, and original reference. Duplicate combinations of those four values are removed.

Alongside static imports and re-exports, supported evidence includes literal dynamic imports and `require` calls, `new URL(..., import.meta.url)`, local JSON `fetch` calls, JSX resource attributes, stylesheet imports and URLs, CSS Module composition, and SVG/HTML resource attributes. External URLs, fragment-only references, unresolved paths, and references without a confirmed local target do not create file edges. Repository code is inspected without execution, and binary asset contents are not retained.

## File graph and contextual graph

`buildGraph.ts` creates one node per file, with a stable `file:` ID followed by its repository-relative path. Nodes carry the file name, path, category, role, and optional route conventions. Node types are chosen from roles, with a generic file type for remaining roles. Resolved relationships become directed edges only when both file nodes exist.

`RepositoryGraph.tsx` currently builds this file graph from classification and relationships. `layoutGraph.ts` positions it with ELK's left-to-right layered layout, allowing room for labels, roles, and route conventions. A separated fallback layout keeps files visible if ELK fails. `FileGraphNode.tsx` renders file cards with incoming and outgoing handles. React Flow supports fitting, panning, zooming, and node dragging. Without module analysis, classified file nodes still render.

`buildContextualGraph.ts` produces a separate projection of the file graph:

- Files and relationships remain canonical; groups reference their IDs.
- Each group belongs to a context file, direction, and category. It counts unique member files and partitions them by role.
- Collapsed connections aggregate relationships by kind and retain original relationship IDs and references.
- Expanded groups reveal member files and their original directed edges. Explicitly expanded files can reveal their own groups, subject to the depth option.
- Options support selected roots, outgoing or incoming exploration, expanded groups/files, and maximum depth. Defaults use outgoing relationships and collapsed groups, choosing roots that also cover disconnected cycles and isolated files.

The server includes this projection in its response, and the loader stores it as `LoadedRepository.contextualGraph`. The current `RepositoryGraph.tsx` does not consume it, so category-group expansion is not yet a UI interaction.

## Archive bounds and failure behavior

Archive processing runs in server memory. Current limits are 32 MiB compressed, 128 MiB decompressed, 24 MiB retained analysis/config text, 2 MiB per selected file, 1,000 selected analysis files, 10,000 archive entries, a 30-second download/extraction timeout, and two concurrent analyses per server process.

The analysis route returns `400` for invalid requests, `429` when concurrency is exhausted, `413` for archive limits, `504` for aborts/timeouts, and `502` for other analysis or upstream failures. These supplemental failures preserve the initial repository result. Failures fetching required repository data, an invalid root package manifest, or a truncated tree prevent a successful load; the current UI has no visible error message.
