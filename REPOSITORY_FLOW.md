# How the repository input works

This guide follows one GitHub URL from the input box to the repository overview. Paths below start at the `arbor/` folder.

## The short version

1. The user types a GitHub repository URL into the input.
2. `RepositoryInput.tsx` checks the URL. The loader asks GitHub for repository details, the file tree, and the root `package.json` when present.
3. The package dependencies are checked for supported technologies while the percentage and 20 bars show progress.
4. When loading succeeds and at least three seconds have passed, the bar fades out and the overview appears.
5. The **Clear** button resets everything so another URL can be entered.

```mermaid
flowchart TD
    Page["app/page.tsx"] --> Repository["organisms/Repository.tsx"]
    Repository --> Controller["organisms/RepositoryInput.tsx"]
    Controller --> Field["molecules/RepositoryInputField.tsx"]
    Field --> Button["atoms/VisualizeButton.tsx"]
    Controller --> Loader["lib/github/loadRepository.ts"]
    Controller --> Handlers["lib/github/repositoryStateHandlers.ts"]
    Loader --> GitHub["lib/github/fetchRepository.ts"]
    GitHub --> API["GitHub API"]
    Loader --> Tree["lib/github/fetchRepositoryTree.ts"]
    Tree --> API
    Loader --> File["lib/github/fetchRepositoryFile.ts"]
    File --> API
    Loader --> Detection["lib/analysis/detectTechStack.ts"]
    Controller --> Loading["molecules/LoadingBar.tsx"]
    Loading --> Percentage["atoms/LoadingPercentage.tsx"]
    Loading --> Segments["atoms/LoadingBarSegment.tsx"]
    Controller --> Overview["organisms/RepositoryOverview.tsx"]
```

## Where each file is and what it does

| File | Job | What the user sees |
| --- | --- | --- |
| [`src/app/layout.tsx`](src/app/layout.tsx) | Sets up the page, Rajdhani font, and Material Icons stylesheet. | The shared font and icons. |
| [`src/app/globals.css`](src/app/globals.css) | Defines the colors and `font-h7`, `font-h8`, and `font-h9` text styles. | The overall colors and typography. |
| [`src/app/page.tsx`](src/app/page.tsx) | Adds the page background and places the `Repository` component on the page. | The repository area on the dark background. |
| [`src/components/organisms/Repository.tsx`](src/components/organisms/Repository.tsx) | Renders `RepositoryInput`. It is the entry point for this feature on the page. | No separate visual element. |
| [`src/components/organisms/RepositoryInput.tsx`](src/components/organisms/RepositoryInput.tsx) | Holds one status-driven state: idle, loading, success, or error. Handles the form, progress timer, and switch from loading to overview. | The input area, then the loading bar or overview below it. |
| [`src/components/molecules/RepositoryInputField.tsx`](src/components/molecules/RepositoryInputField.tsx) | Combines the text input with the button. It receives its value and actions from `RepositoryInput`. | The GitHub URL box and button. |
| [`src/components/molecules/RepositoryInputField.module.css`](src/components/molecules/RepositoryInputField.module.css) | Styles the input and browser autofill text. A loaded URL uses the dim `crim-500-32` color. | The input text color and autofill appearance. |
| [`src/components/atoms/VisualizeButton.tsx`](src/components/atoms/VisualizeButton.tsx) | Shows **Visualize**, **Loading**, or **Clear** based on the state it receives. Clear calls the callback passed down from `RepositoryInput`. | The button label and clear icon. |
| [`src/components/molecules/LoadingBar.tsx`](src/components/molecules/LoadingBar.tsx) | Turns the progress number into 20 bar states and combines the number with the bars. | The percentage and row of bars. |
| [`src/components/atoms/LoadingPercentage.tsx`](src/components/atoms/LoadingPercentage.tsx) | Displays the current percentage in a 35 px wide, left aligned space using `font-h8`. | `0%`, `5%`, and so on up to `100%`. |
| [`src/components/atoms/LoadingBarSegment.tsx`](src/components/atoms/LoadingBarSegment.tsx) | Draws one 12×28 px bar. An unfilled bar is invisible but still keeps its place. | One red bar when its step is reached. |
| [`src/components/organisms/RepositoryOverview.tsx`](src/components/organisms/RepositoryOverview.tsx) | Arranges the overview groups and receives repository details, tree counts, and tech stack. | The bordered overview with metadata, technologies, counts, and placeholders. |
| [`src/components/atoms/OverviewTitle.tsx`](src/components/atoms/OverviewTitle.tsx) | Displays a small label and a larger value, with an optional badge. | Rows such as Owner, Branch, and Files. |
| [`src/components/atoms/TechStackItem.tsx`](src/components/atoms/TechStackItem.tsx) | Displays one technology and its separator. | A name such as React followed by `|`, except on the last item. |
| [`src/components/molecules/OverviewName.tsx`](src/components/molecules/OverviewName.tsx) | Groups the owner and repository rows. | Owner and repository name. |
| [`src/components/molecules/OverviewDescription.tsx`](src/components/molecules/OverviewDescription.tsx) | Groups the description label and value. | Repository description or `-`. |
| [`src/components/molecules/OverviewTechStack.tsx`](src/components/molecules/OverviewTechStack.tsx) | Groups detected technology names. | Tech stack names or `-`. |
| [`src/components/molecules/OverviewCodebase.tsx`](src/components/molecules/OverviewCodebase.tsx) | Counts files, directories, and package dependencies. | Files, Folders, and Dependencies. |
| [`src/components/molecules/OverviewApi.tsx`](src/components/molecules/OverviewApi.tsx) | Holds fields planned for later analysis. | API Endpoints and Database, both `-` for now. |
| [`src/components/molecules/OverviewInfo.tsx`](src/components/molecules/OverviewInfo.tsx) | Formats the last updated date and holds the entry point placeholder. | Entry Point as `-` and Last Updated. |
| [`src/components/organisms/RepositoryInput.module.css`](src/components/organisms/RepositoryInput.module.css) | Animates the overview as it appears. It skips the animation when reduced motion is preferred. | The smooth fade and small upward movement. |
| [`src/lib/github/fetchRepository.ts`](src/lib/github/fetchRepository.ts) | Checks that the text is a GitHub repository URL, then requests data from the GitHub API and selects the fields the app needs. | Nothing directly; it supplies data for the overview. |
| [`src/lib/github/fetchRepositoryTree.ts`](src/lib/github/fetchRepositoryTree.ts) | Requests the default branch's recursive Git tree and turns its entries into files and directories. It rejects truncated responses. | Nothing yet; the structured tree is logged to the console. |
| [`src/lib/github/fetchRepositoryFile.ts`](src/lib/github/fetchRepositoryFile.ts) | Fetches one file by its SHA from GitHub and decodes its Base64 content. | Nothing directly. |
| [`src/lib/analysis/detectTechStack.ts`](src/lib/analysis/detectTechStack.ts) | Looks at `dependencies` and `devDependencies` in `package.json` for the initial eight technologies. | Supplies the Tech Stack names and dependency count. |
| [`src/lib/github/loadRepository.ts`](src/lib/github/loadRepository.ts) | Runs the details and tree requests, fetches the root `package.json` if present, and stores the detected stack with the results. | Nothing directly; it logs the tree and detected technologies. |
| [`src/lib/github/repositoryStateHandlers.ts`](src/lib/github/repositoryStateHandlers.ts) | Defines the clear and error state handlers. The error handler also logs the error. | Clear empties the form; errors leave the URL editable. |
| [`src/types/repository.ts`](src/types/repository.ts) | Describes the GitHub responses, repository details, tree items, tech stack, combined result, and status-driven input state. | Nothing directly; it helps TypeScript check the data. |

An **atom** is a small piece, such as one bar or one button. A **molecule** combines a few pieces. An **organism** brings them together and handles a larger part of the page.

## How the files talk to each other

`RepositoryInput.tsx` is the coordinator. Its single state has one of four statuses: `idle`, `loading`, `success`, or `error`. The loading status holds the timer and progress; the success status holds both GitHub results. It passes the current URL, button state, and event handlers to `RepositoryInputField.tsx`. The field gives the URL box an `onChange` callback and passes the button state and `onClear` callback to `VisualizeButton.tsx`. Clear uses `handleClear()` from `repositoryStateHandlers.ts` to return to an empty idle state.

On submit, `RepositoryInput.tsx` calls `parseGitHubRepositoryUrl(url)`. A valid URL such as `https://github.com/owner/repo` becomes `{ owner, name }`. Invalid text returns `null`, so no request starts. It then calls `loadRepository(owner, name)`. The loader fetches details and the recursive file tree. It looks for a file whose path is exactly `package.json`, fetches that file using its SHA, parses its JSON, and passes its dependency lists to `detectTechStack()`.

While the request runs, `RepositoryInput.tsx` passes a `progress` number to `LoadingBar.tsx`. The number moves in 5% steps over three seconds. Each step reveals one of 20 `LoadingBarSegment` atoms, from left to right. `LoadingPercentage` shows the same number. The loading bar sits 16 px below the input field; its number and bars have a 4 px gap, and the bars also have 4 px gaps.

If the requests and analysis finish in less than three seconds, the app waits for the rest of the three seconds. If they take longer, the bar can stay at 100% until they finish. On success, `RepositoryInput.tsx` stores the details, tree, and tech stack together and passes them to `RepositoryOverview.tsx`. The bar fades out while the overview fades in, and the button changes to **Clear**.

## Which GitHub information is kept and shown

`fetchRepository.ts` keeps these values in `RepositoryData`: `name`, `owner`, `fullName`, `description`, `primaryLanguage`, `defaultBranch`, `visibility`, `url`, and `updatedAt`. The full API response and the selected fields are logged in the browser console.

`fetchRepositoryTree.ts` keeps the root tree SHA and a list of items. Each item has a `name`, full `path`, `type` (`file` or `directory`), and `sha`. A submodule is marked as a directory with `isSubmodule: true`; its contents live in another repository. The tree supplies the Files and Folders counts and is logged in the browser console.

When a root `package.json` exists, the app counts unique names across `dependencies` and `devDependencies` and detects React, Next.js, Vue, Angular, Svelte, TypeScript, Tailwind CSS, and Vite. If no root package file exists, Tech Stack and Dependencies display `-`. The overview also shows owner, repository name, description, default branch, visibility, and last updated date. API Endpoints, Database, and Entry Point display `-` for now.

If the URL is invalid, the form stays as it is. If a GitHub request fails, `package.json` cannot be parsed, or GitHub marks the tree response as truncated, `handleError()` logs the error; after the minimum loading time, the state becomes `error`, the loading bar goes away, and no overview is shown. A truncated tree is incomplete, so it is never stored as a successful result. There is currently no visible error message.
