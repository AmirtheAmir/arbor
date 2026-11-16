# Arbor

Arbor visualizes public GitHub repositories as interactive file and dependency graphs. Built with Next.js and TypeScript, it classifies files, detects declared technologies and supported service usage, and identifies Next.js routes and application entry points.

[Live Demo](https://arborengine.vercel.app/)

## Overview

Arbor helps developers orient themselves in an unfamiliar codebase by connecting repository metadata, file responsibilities, and source dependencies in one view. Users submit a public GitHub repository, inspect its overview, and follow relationships between files on a navigable graph.

Analysis focuses on public Next.js projects and supported JavaScript, TypeScript, stylesheet, and markup files. Technology detection reads the root package manifest, while source analysis uses static evidence to identify relationships and supported integrations; runtime behavior and dynamically computed paths are outside its scope.

## Key Features

- **Repository Overview:** Display repository owner, name, default branch, visibility, and file and folder counts from GitHub metadata and the recursive tree.
- **Technology Detection:** Match root dependencies and development dependencies against a categorized technology registry, retaining the package evidence for each match.
- **File Classification:** Categorize files using source behavior, framework conventions, formats, and path rules to distinguish UI, routing, application logic, data, tests, and other responsibilities.
- **Dependency Mapping:** Connect files through resolved imports, re-exports, literal dynamic imports, stylesheet dependencies, and asset references, including supported path aliases.
- **Entry Point Detection:** Identify Next.js pages, API routes, and application shells, plus React bootstrap files with supporting import evidence; expand entries to inspect their type and route.
- **Service Detection:** Identify supported SDKs and HTTP clients, including Supabase, Firebase, Stripe, AWS SDK, Prisma, Axios, and Fetch, with statically recognized operations.
- **Interactive Graph:** Pan and zoom across file nodes, select nodes or edges to highlight direct relationships, and center the view on a selected file.

## Tech Stack

- **Core:** Next.js App Router, React, TypeScript
- **Styling & Animation:** Tailwind CSS, CSS Modules, GSAP
- **Backend & Analysis:** Node.js, Worker Threads, ts-morph, TypeScript Compiler API
- **Graph Visualization:** React Flow, ELK.js
- **Integrations:** GitHub REST API, GitHub codeload, Vercel Analytics
- **Tooling:** npm, ESLint, React Compiler

## Technical Highlights

- **Archive Processing Pipeline:** A Node.js stream pipeline decompresses GitHub branch archives and incrementally extracts selected text files and root alias configuration in memory before passing them to an analysis worker. See the [processing flow](arbor_flow.md).
- **Shared AST Analysis:** A single in-memory ts-morph project supplies parsed source to dependency, classification, and service analyzers. A shared resolver combines repository paths with root tsconfig or jsconfig aliases to resolve internal references.
- **Graph Layout and Routing:** Stable file paths identify nodes, and relationships are grouped by directed file pair. ELK supplies dependency ordering, followed by grid placement and custom orthogonal edge routing, with a vertical fallback layout.
- **Progress and Recovery:** NDJSON records report server analysis stages, while the client reserves completion for graph initialization. If supplemental analysis fails, repository metadata, technology detection, and path-based classification remain available.

## Getting Started

### Clone Repository

```bash
git clone https://github.com/AmirtheAmir/arbor.git
cd arbor
```

### Install Dependencies

```bash
npm install
```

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

