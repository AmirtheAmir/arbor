# Arbor

**Architecture Behind Code**

Explore a public GitHub repository as an interactive map of files, dependencies and entry points.

[Live demo & application preview](https://arborengine.vercel.app/)

## Overview

Arbor helps you understand a codebase without opening every file. Submit a repository, review its stack and entry points, then follow the connections between files.

It loads GitHub metadata and the file tree, detects installed technologies, analyzes supported source files and builds an architecture graph.

## Key Features

- GitHub repository metadata and file-tree analysis.
- Package-based technology detection across 20 categories.
- Semantic file classification using source evidence and path conventions.
- Dependency visualization for imports, re-exports, stylesheets and assets.
- Next.js entry-point and API-route detection.
- Interactive architecture graph with direct-dependency highlighting.
- Repository overview with owner, branch, visibility, file counts and detected services.

## Technology Stack

| Area | Tools |
| --- | --- |
| Frontend framework | Next.js App Router, React |
| Programming language | TypeScript |
| Styling & animation | Tailwind CSS, CSS Modules, GSAP |
| Repository analysis | ts-morph and the TypeScript AST |
| Graph visualization | React Flow (`@xyflow/react`), ELK.js |
| Infrastructure & deployment | Node.js 24, Vercel, Vercel Analytics |

## Getting Started

Install Node.js 24, npm and Git, then run:

```bash
git clone https://github.com/AmirtheAmir/arbor.git
cd arbor
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000).

No API keys or environment file are required for public repositories. Optional archive deadlines use `ARBOR_ARCHIVE_TIMEOUT_MS` and `ARBOR_ARCHIVE_IDLE_TIMEOUT_MS`.

For a production check:

```bash
npm run lint
npm run build
npm start
```

On Vercel, use Node.js 24. Enable `supportsCancellation: true` for `src/app/api/analyze-modules/route.ts` in your local Vercel function configuration.

## Usage

1. Enter `github.com/owner/repository` after the fixed `https://` prefix and select **Visualize**.
2. Review repository information, detected technologies and external services.
3. Expand an entry point to see its type and route.
4. Click a graph node or edge to highlight direct relationships. Hover a node for its full path.
5. Drag the canvas to pan, scroll or pinch to zoom, and click the background to clear selection.

Each node represents a file and its category. Directed connections represent imports, exports or asset references. Select **Clear** and confirm to start again.

## Supported Repositories

Arbor currently targets **public Next.js repositories**. It also recognizes many npm technologies and React bootstrap files, while framework-specific route detection focuses on Next.js.

- **Source analysis:** JS, JSX, TS, TSX and their supported module variants.
- **Resource analysis:** CSS, SCSS, Sass, Less, SVG, HTML, HTM and XHTML.
- **Other files:** Can appear as categorized nodes or relationship targets; binary contents are not analyzed.

Private repositories, runtime behavior and dynamically computed paths are not supported. Technology detection reads only the root manifest. Large repositories may exceed processing limits, and dense graphs can be slow in the browser.

## Architecture

`Repository URL → metadata, tree & root manifest → archive extraction → analysis worker → graph`

The browser loads repository information and renders the graph. The Node.js API handles bounded downloads and delegates source analysis to a cancellable worker.

See [arobr_flow.md](arobr_flow.md) for the processing flow, API structures and recovery paths.

## Security & Performance

Repository code is parsed as data and is never executed. Archive text is processed in memory and cleared after analysis; Arbor does not persist repository source in a database or write archive files to disk.

| Resource | Limit |
| --- | --- |
| Analysis request JSON | 2 MiB |
| Total tree entries, including assets and directories | 10,000 |
| Selected analysis files | 1,000 |
| Retained archive text / individual file | 24 MiB / 2 MiB |
| Requests per IP | 3 per rolling minute |
| Active analyses | 1 per IP; 2 per server instance |

IP limits are per instance and reset on restart. Outside Vercel, requests share a local quota bucket. Timeouts and cancellation bound server work; the flow guide lists all archive and worker limits.

Repository metadata is fetched from GitHub in the browser; selected source text is processed on the server. The app also includes Vercel Analytics.

## Roadmap

Proposed improvements, with no release schedule:

- More framework-specific route and entry-point support.
- Bounded manifest downloads and better handling of dense graphs.
- Consistent analysis of a single pinned commit.

## Contributing

Keep changes focused and follow the existing atoms, molecules and organisms structure. Include reproduction steps and describe how a change was checked.

For bug reports, include a public repository URL, expected behavior and browser details. For feature requests, explain the use case. Run lint and a production build before submitting a change.

## License & Credits

No license file is currently included in this repository.

Created by [AmirtheAmir](https://github.com/AmirtheAmir). Built with Next.js, React, Tailwind CSS, GSAP, ts-morph, React Flow and ELK.js, with repository data from GitHub.
