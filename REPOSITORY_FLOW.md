# How the repository input works

This guide follows one GitHub URL from the input box to the repository overview. Paths below start at the `arbor/` folder.

## The short version

1. The user enters the part of a GitHub repository URL after the fixed `https://` prefix, or pastes a full URL and the field removes its prefix.
2. `RepositoryInput.tsx` checks the URL. The loader asks GitHub for repository details, the file tree, and the root `package.json` when present.
3. The tree's files are classified, package dependencies are checked for supported technologies, and a server route downloads one public repository archive to analyze modules, entry points, and external integrations while the percentage and 23 bars show progress.
4. When loading succeeds and at least three seconds have passed, the bar fades out and the overview appears beside an interactive repository graph.
5. The **Clear** button resets everything so another URL can be entered.

```mermaid
flowchart TD
    Page["app/page.tsx"] --> Controller["organisms/RepositoryInput.tsx"]
    Controller --> Field["molecules/RepositoryInputField.tsx"]
    Field --> Button["atoms/VisualizeButton.tsx"]
    Controller --> Loader["lib/github/loadRepository.ts"]
    Loader --> GitHub["lib/github/fetchRepository.ts"]
    GitHub --> API["GitHub API"]
    Loader --> Tree["lib/github/fetchRepositoryTree.ts"]
    Tree --> API
    Loader --> File["lib/github/fetchRepositoryFile.ts"]
    File --> API
    Loader --> Detection["lib/analysis/detectTechStack.ts"]
    Loader --> Classification["lib/analysis/classifyRepositoryFiles.ts"]
    Loader --> Route["app/api/analyze-modules/route.ts"]
    Route --> Archive["lib/github/fetchRepositoryArchive.ts"]
    Archive --> PublicArchive["GitHub public archive"]
    Archive --> Extraction["lib/github/extractRepositoryArchive.ts"]
    Route --> Modules["lib/analysis/analyzeModuleRelationships.ts"]
    Route --> EntryPoints["lib/analysis/detectEntryPoints.ts"]
    Route --> Services["lib/analysis/detectExternalServices.ts"]
    Controller --> Loading["molecules/LoadingBar.tsx"]
    Loading --> Percentage["atoms/LoadingPercentage.tsx"]
    Loading --> Segments["atoms/LoadingBarSegment.tsx"]
    Controller --> Overview["organisms/RepositoryOverview.tsx"]
    Controller --> Graph["organisms/RepositoryGraph.tsx"]
    Graph --> Builder["lib/visualization/buildGraph.ts"]
    Graph --> LayoutGraph["lib/visualization/layoutGraph.ts"]
    Graph --> FileNode["molecules/FileGraphNode.tsx"]
    Overview --> Information["organisms/RepositoryInformation.tsx"]
    Overview --> Detail["organisms/RepositoryDetail.tsx"]
    Detail --> EntryView["molecules/OverviewEntryPoints.tsx"]
    Detail --> ServiceView["molecules/OverviewExternalServices.tsx"]
```

## Where each file is and what it does

| File | Job | What the user sees |
| --- | --- | --- |
| [`src/app/layout.tsx`](src/app/layout.tsx) | Sets up the page, Rajdhani font, and Material Icons stylesheet. | The shared font and icons. |
| [`src/app/globals.css`](src/app/globals.css) | Defines the colors and `font-h1`, `font-h7`, and `font-h8` text styles and loads React Flow's stylesheet. | The overall colors, typography, and graph interactions. |
| [`src/app/page.tsx`](src/app/page.tsx) | Adds the page background and places `RepositoryInput` on the page. | The repository area on the light background. |
| [`src/components/organisms/RepositoryInput.tsx`](src/components/organisms/RepositoryInput.tsx) | Holds one status-driven state: idle, loading, success, or error. Handles the form, progress timer, and switch from loading to overview. | The input area, then the loading bar or overview below it. |
| [`src/components/molecules/RepositoryInputField.tsx`](src/components/molecules/RepositoryInputField.tsx) | Combines the fixed `https://` prefix, editable URL suffix, and button. It removes a pasted or typed protocol prefix. | The GitHub URL box and button. |
| [`src/components/molecules/RepositoryInputField.module.css`](src/components/molecules/RepositoryInputField.module.css) | Styles the input and browser autofill text. | The input text color and autofill appearance. |
| [`src/components/atoms/VisualizeButton.tsx`](src/components/atoms/VisualizeButton.tsx) | Shows **Visualize**, **Loading**, or **Clear** based on the state it receives. Clear calls the callback passed down from `RepositoryInput`. | The button label and clear icon. |
| [`src/components/molecules/LoadingBar.tsx`](src/components/molecules/LoadingBar.tsx) | Turns the progress number into 23 bar states and combines the number with the bars. | The percentage and row of bars. |
| [`src/components/atoms/LoadingPercentage.tsx`](src/components/atoms/LoadingPercentage.tsx) | Displays the current percentage in a 35 px wide, left aligned space using `font-h8`. | `0%`, `5%`, and so on up to `100%`. |
| [`src/components/atoms/LoadingBarSegment.tsx`](src/components/atoms/LoadingBarSegment.tsx) | Draws one 14×28 px bar. An unfilled bar is invisible but still keeps its place. | One red bar when its step is reached. |
| [`src/components/organisms/RepositoryOverview.tsx`](src/components/organisms/RepositoryOverview.tsx) | Arranges repository information and details. | The two bordered overview sections. |
| [`src/components/organisms/RepositoryInformation.tsx`](src/components/organisms/RepositoryInformation.tsx) | Shows owner, name, and branch with a visibility badge. | Three rows in the information section. |
| [`src/components/organisms/RepositoryDetail.tsx`](src/components/organisms/RepositoryDetail.tsx) | Shows tech stack, file and folder counts, entry points, and external services. | Five rows in the details section. |
| [`src/components/atoms/OverviewTitle.tsx`](src/components/atoms/OverviewTitle.tsx) | Displays a small label and a larger value, with an optional badge. | Rows such as Owner, Branch, and Files. |
| [`src/components/atoms/TechStackItem.tsx`](src/components/atoms/TechStackItem.tsx) | Displays one technology and its separator. | A name such as React followed by `|`, except on the last item. |
| [`src/components/molecules/OverviewTechStack.tsx`](src/components/molecules/OverviewTechStack.tsx) | Groups detected technology names. | Tech stack names or `-`. |
| [`src/components/molecules/OverviewEntryPoints.tsx`](src/components/molecules/OverviewEntryPoints.tsx) | Shows the server-detected entry points and expands a path to show its type and route. | Paths with `arrow_right` or `arrow_drop_down`, metadata when expanded, or `-`. |
| [`src/components/molecules/OverviewExternalServices.tsx`](src/components/molecules/OverviewExternalServices.tsx) | Shows detected integration names and operations. | Names with evidence-backed operations, or `-`. |
| [`src/components/molecules/FileGraphNode.tsx`](src/components/molecules/FileGraphNode.tsx) | Renders a graph file's name and category with incoming and outgoing React Flow handles; exports the custom node type registry. | File nodes in the graph preview. |
| [`src/components/organisms/RepositoryGraph.tsx`](src/components/organisms/RepositoryGraph.tsx) | Builds the visual graph from loaded classification and module relationships, applies ELK positions, and renders React Flow. | A pannable, zoomable graph beside the overview, with draggable file nodes and relationship edges. |
| [`src/components/organisms/RepositoryInput.module.css`](src/components/organisms/RepositoryInput.module.css) | Animates the overview as it appears. It skips the animation when reduced motion is preferred. | The smooth fade and small upward movement. |
| [`src/lib/github/fetchRepository.ts`](src/lib/github/fetchRepository.ts) | Checks that the text is a GitHub repository URL, then requests data from the GitHub API and selects the fields the app needs. | Nothing directly; it supplies data for the overview. |
| [`src/lib/github/fetchRepositoryTree.ts`](src/lib/github/fetchRepositoryTree.ts) | Requests the default branch's recursive Git tree and turns its entries into files and directories. It rejects truncated responses. | The tree supplies file and folder counts and entry points. |
| [`src/lib/github/fetchRepositoryFile.ts`](src/lib/github/fetchRepositoryFile.ts) | Fetches the root `package.json` by its SHA from GitHub and decodes its Base64 content. | Nothing directly. |
| [`src/lib/github/fetchRepositoryArchive.ts`](src/lib/github/fetchRepositoryArchive.ts) | Downloads one public `.tar.gz` archive and streams it through bounded decompression in server memory. | Nothing directly. |
| [`src/lib/github/extractRepositoryArchive.ts`](src/lib/github/extractRepositoryArchive.ts) | Reads tar entries in memory and retains only selected JS/TS files and the root TS/JS config. | Nothing directly. |
| [`src/lib/analysis/detectTechStack.ts`](src/lib/analysis/detectTechStack.ts) | Looks at `dependencies` and `devDependencies` in `package.json` for the initial eight technologies. | Supplies the Tech Stack names. |
| [`src/lib/analysis/classifyRepositoryFiles.ts`](src/lib/analysis/classifyRepositoryFiles.ts) | Assigns each file in the tree to one of ten categories and counts the files in each category. | Nothing yet; the result is logged to the browser console. |
| [`src/lib/analysis/analyzeModuleRelationships.ts`](src/lib/analysis/analyzeModuleRelationships.ts) | Uses ts-morph to identify static imports, exports, re-exports, and resolved internal module paths. | Nothing yet; the result is logged to the browser console. |
| [`src/lib/visualization/buildGraph.ts`](src/lib/visualization/buildGraph.ts) | Converts classified repository files and resolved module relationships into typed graph nodes and directed edges. | Supplies the graph preview. |
| [`src/lib/visualization/layoutGraph.ts`](src/lib/visualization/layoutGraph.ts) | Positions graph nodes with ELK's left-to-right layered layout and falls back to separated positions if layout fails. | Keeps file nodes from overlapping in the graph preview. |
| [`src/lib/analysis/detectEntryPoints.ts`](src/lib/analysis/detectEntryPoints.ts) | Combines tree paths, file categories, and module imports to detect Next.js routes and React application starts. | Supplies paths, entry types, and route patterns. |
| [`src/lib/analysis/detectExternalServices.ts`](src/lib/analysis/detectExternalServices.ts) | Reuses the parsed source files to identify SDK and HTTP client integrations and operations supported by source calls. | Supplies service names and operations. |
| [`src/app/api/analyze-modules/route.ts`](src/app/api/analyze-modules/route.ts) | Limits concurrent analyses, gets selected source contents from one archive, runs all three analyzers, and releases source references. | Nothing directly. |
| [`src/lib/github/loadRepository.ts`](src/lib/github/loadRepository.ts) | Loads repository details and tree, classifies files, detects the tech stack, and requests server analysis. | Passes entry points and services to the overview; it logs classification and module relationships. |
| [`src/types/repository.ts`](src/types/repository.ts) | Describes repository data, tree items, file categories, entry points, external services, tech stack, combined result, and input state. | Nothing directly; it helps TypeScript check the data. |
| [`src/types/moduleRelationships.ts`](src/types/moduleRelationships.ts) | Describes detected imports, exports, and resolved internal relationships. | Nothing directly; it helps TypeScript check the data. |

An **atom** is a small piece, such as one bar or one button. A **molecule** combines a few pieces. An **organism** brings them together and handles a larger part of the page.

## How the files talk to each other

`RepositoryInput.tsx` is the coordinator. Its single state has one of four statuses: `idle`, `loading`, `success`, or `error`. The loading status holds the timer and progress; the success status holds the loaded repository data, tree, tech stack, file classification, optional module relationships, entry points, and external services. It passes the editable URL suffix, button state, and event handlers to `RepositoryInputField.tsx`. The field shows a fixed `https://`, strips an `https://` or `http://` prefix from pasted or typed text, and passes button state and `onClear` to `VisualizeButton.tsx`. Clear restores the empty idle state.

On submit, `RepositoryInput.tsx` calls `parseGitHubRepositoryUrl(url)`. The parser adds the fixed `https://` prefix to an editable suffix such as `github.com/owner/repo` and returns `{ owner, name }`. Invalid text returns `null`, so no request starts. It then calls `loadRepository(owner, name)`. The loader fetches details and the recursive file tree, classifies its files, and logs that result. It also looks for a file whose path is exactly `package.json`, fetches that file using its SHA, parses its JSON, and passes its dependency lists to `detectTechStack()`. The loader sends the repository and tree to `/api/analyze-modules`. The server downloads one public GitHub archive, extracts only the source files needed for analysis plus a root `tsconfig.json` or `jsconfig.json`, and parses those contents once with ts-morph. It uses the module result and tree to detect entry points, then scans the same parsed source for service operations. A failed server analysis leaves the overview data available.

While the request runs, `RepositoryInput.tsx` passes a `progress` number to `LoadingBar.tsx`. The number moves in 5% steps over three seconds. Progress fills a row of 23 `LoadingBarSegment` atoms from left to right. `LoadingPercentage` shows the same percentage. The loading bar sits 32 px below the input field; its number and bars have a 2 px gap, and the bars have 4 px gaps.

If the requests and analysis finish in less than three seconds, the app waits for the rest of the three seconds. If they take longer, the bar can stay at 100% until they finish. On success, `RepositoryInput.tsx` stores the details, tree, tech stack, file classification, module relationships, entry points, and external services together. It passes the overview data to `RepositoryOverview.tsx` and the classification and module relationships to `RepositoryGraph.tsx`. The overview renders the details, tree counts, tech stack, expandable entry points, and service operations; the graph renders classified files and resolved relationships. The bar fades out while the overview fades in, and the button changes to **Clear**.

## Which GitHub information is kept and shown

`fetchRepository.ts` keeps only the repository fields currently used by the app: `name`, `owner`, `defaultBranch`, and `visibility`.

`fetchRepositoryTree.ts` keeps the root tree SHA and a list of items. Each item has a `name`, full `path`, `type` (`file` or `directory`), and `sha`. A submodule is marked as a directory with `isSubmodule: true`; its contents live in another repository. The tree supplies the Files and Folders counts and the known entry point paths.

`classifyRepositoryFiles.ts` filters out directories and assigns every file exactly one category using its extension, filename, and path. It recognizes React and Next.js App Router and Pages Router conventions. Its categories are Components, Pages, Layouts, API Routes, Hooks, Utilities, Services, Configuration, Tests, and Other. The result contains each file with its category and a count for every category, including zero counts. `loadRepository.ts` keeps this result in `LoadedRepository.fileClassification` and logs it to the browser console. No classification rows appear in the overview yet.

`analyzeModuleRelationships.ts` reads JavaScript and TypeScript source files extracted from the archive. It distinguishes internal imports from external packages, resolves relative paths and configured aliases when the matching file exists, and records named exports, default exports, re-exports, and internal relationships. The browser logs the analysis result when it succeeds. It is `null` if analysis is unavailable, without blocking the overview.

`buildGraph.ts` takes `RepositoryFileClassification` and `ModuleAnalysisResult`, makes one node for each repository file, retains its display category, and maps file categories to node types such as `page`, `component`, and `api-route`. A file node ID is `file:` plus its repository-relative path, so it stays stable across builds. Each resolved import or re-export becomes a directed edge from the importing file to its target. Edge IDs use relationship positions so repeated imports remain distinct; relationships without both file nodes are omitted.

`FileGraphNode.tsx` defines one reusable React Flow node for all graph file types. It displays the file name and classification category using the existing Tailwind colors and typography, with a target handle on the left and a source handle on the right. Its exported `fileGraphNodeTypes` object registers every type emitted by `buildGraph.ts` in `RepositoryGraph.tsx`. `layoutGraph.ts` arranges those nodes with ELK's left-to-right layered algorithm, reserves space for long file names, and uses separated fallback positions if layout fails. The graph fits all nodes after each layout and allows zooming, panning, and node dragging. If module analysis is unavailable, it still shows classified file nodes without relationship edges. The graph appears beside the existing input and overview column with a 12 px gap.

`detectEntryPoints.ts` uses framework file conventions plus classification and import evidence. Next.js App Router `page` and `route` files become pages and API routes; route groups are removed from URL patterns while dynamic segments remain visible, such as `/products/[id]`. Parallel and intercepting entries receive `route: null` because a path alone does not establish their URL. Root App Router layouts and Pages Router `_app` are application entries with `route: null`. React `main` or `index` files count as application entries only when they import `react-dom` or `react-dom/client`. Special files such as `loading`, `_document`, and ordinary components are not listed. The overview expands a row to show its type and route, and shows `-` when there are no entries.

`detectExternalServices.ts` uses package imports and calls in the same parsed source to identify Supabase, Firebase, Stripe, Axios, external Fetch API calls, AWS SDK, and Prisma. The returned records contain a name, a category (`External Service`, `HTTP Client`, or `Database Tooling`), operations, and source-file paths. Static imports of exported client objects or factories can connect an SDK setup file with its usage file. Operations are added only when the call reveals them: Supabase table methods, Stripe SDK methods mapped to HTTP verbs, Axios methods, `fetch` calls with literal external URLs, Firebase functions, AWS command constructors, and Prisma client methods. Relative `fetch` calls to the application's own routes are excluded from external services. If a package is imported but no supported operation is clear, its operations array is empty. The overview lists the names and operations, or `-` when no integration is found.

Archive processing stays on the server and writes no repository files to disk. It streams the compressed download through decompression, skips unrelated tar entries, and releases retained source strings after analysis. Limits are 32 MiB compressed, 128 MiB total decompressed, 24 MiB retained source/config content, 2 MiB per selected file, 1,000 source files, 10,000 archive entries, a 30-second download/extraction timeout, and two concurrent analyses per server process. The route returns a limit or upstream error when these constraints are exceeded; the repository overview still appears.

When a root `package.json` exists, the app counts unique names across `dependencies` and `devDependencies` and detects React, Next.js, Vue, Angular, Svelte, TypeScript, Tailwind CSS, and Vite. If no root package file exists, Tech Stack displays `-`. The overview shows owner, repository name, default branch, visibility, tech stack, file and folder counts, detected entry points, and detected integrations. If server analysis fails, the last two sections display `-` while the repository overview still appears.

If the URL is invalid, the form stays as it is. If a GitHub request fails, `package.json` cannot be parsed, or GitHub marks the tree response as truncated, the state becomes `error` after the minimum loading time, the loading bar goes away, and no overview is shown. A truncated tree is incomplete, so it is never stored as a successful result. There is currently no visible error message.
