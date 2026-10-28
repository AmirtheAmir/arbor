# How the repository input works

This guide follows one GitHub URL from the input box to the repository overview. Paths below start at the `arbor/` folder.

## The short version

1. The user types a GitHub repository URL into the input.
2. `RepositoryInput.tsx` checks the URL, asks GitHub for repository details, and then asks for the complete file tree.
3. A percentage and 20 bars show progress over at least three seconds while both requests run.
4. When both requests succeed and those three seconds have passed, the loading bar fades out and the overview appears.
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
    Controller --> Loading["molecules/LoadingBar.tsx"]
    Loading --> Percentage["atoms/LoadingPercentage.tsx"]
    Loading --> Segments["atoms/LoadingBarSegment.tsx"]
    Controller --> Overview["organisms/RepositoryOverview.tsx"]
```

## Where each file is and what it does

| File | Job | What the user sees |
| --- | --- | --- |
| [`src/app/layout.tsx`](src/app/layout.tsx) | Sets up the page, Tektur font, and Material Icons stylesheet. | The shared font and icons. |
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
| [`src/components/organisms/RepositoryOverview.tsx`](src/components/organisms/RepositoryOverview.tsx) | Receives the fetched repository and displays its full name and, if present, its description. | The repository name and description after loading. |
| [`src/components/organisms/RepositoryInput.module.css`](src/components/organisms/RepositoryInput.module.css) | Animates the overview as it appears. It skips the animation when reduced motion is preferred. | The smooth fade and small upward movement. |
| [`src/lib/github/fetchRepository.ts`](src/lib/github/fetchRepository.ts) | Checks that the text is a GitHub repository URL, then requests data from the GitHub API and selects the fields the app needs. | Nothing directly; it supplies data for the overview. |
| [`src/lib/github/fetchRepositoryTree.ts`](src/lib/github/fetchRepositoryTree.ts) | Requests the default branch's recursive Git tree and turns its entries into files and directories. It rejects truncated responses. | Nothing yet; the structured tree is logged to the console. |
| [`src/lib/github/loadRepository.ts`](src/lib/github/loadRepository.ts) | Runs the repository details request, then the tree request, and returns both results together. | Nothing directly; it logs the structured tree. |
| [`src/lib/github/repositoryStateHandlers.ts`](src/lib/github/repositoryStateHandlers.ts) | Defines the clear and error state handlers. The error handler also logs the error. | Clear empties the form; errors leave the URL editable. |
| [`src/types/repository.ts`](src/types/repository.ts) | Describes the GitHub responses, repository details, tree items, combined result, and status-driven input state. | Nothing directly; it helps TypeScript check the data. |

An **atom** is a small piece, such as one bar or one button. A **molecule** combines a few pieces. An **organism** brings them together and handles a larger part of the page.

## How the files talk to each other

`RepositoryInput.tsx` is the coordinator. Its single state has one of four statuses: `idle`, `loading`, `success`, or `error`. The loading status holds the timer and progress; the success status holds both GitHub results. It passes the current URL, button state, and event handlers to `RepositoryInputField.tsx`. The field gives the URL box an `onChange` callback and passes the button state and `onClear` callback to `VisualizeButton.tsx`. Clear uses `handleClear()` from `repositoryStateHandlers.ts` to return to an empty idle state.

On submit, `RepositoryInput.tsx` calls `parseGitHubRepositoryUrl(url)`. A valid URL such as `https://github.com/owner/repo` becomes `{ owner, name }`. Invalid text returns `null`, so no request starts. It then calls `loadRepository(owner, name)`. That file calls `fetchRepository(owner, name)` for details and uses the returned `owner`, `name`, and `defaultBranch` to call `fetchRepositoryTree(repository)` for the recursive file tree.

While the request runs, `RepositoryInput.tsx` passes a `progress` number to `LoadingBar.tsx`. The number moves in 5% steps over three seconds. Each step reveals one of 20 `LoadingBarSegment` atoms, from left to right. `LoadingPercentage` shows the same number. The loading bar sits 16 px below the input field; its number and bars have a 4 px gap, and the bars also have 4 px gaps.

If both GitHub requests finish in less than three seconds, the app waits for the rest of the three seconds. If they take longer, the bar can stay at 100% until both finish. After both succeed, `RepositoryInput.tsx` changes to the `success` status, storing the details and tree together, and passes the details to `RepositoryOverview.tsx`. The bar fades out while the overview fades in, and the button changes to **Clear**.

## Which GitHub information is kept and shown

`fetchRepository.ts` keeps these values in `RepositoryData`: `name`, `owner`, `fullName`, `description`, `primaryLanguage`, `defaultBranch`, `visibility`, `url`, and `updatedAt`. The full API response and the selected fields are logged in the browser console.

`fetchRepositoryTree.ts` keeps the root tree SHA and a list of items. Each item has a `name`, full `path`, `type` (`file` or `directory`), and `sha`. A submodule is marked as a directory with `isSubmodule: true`; its contents live in another repository. The structured tree is logged in the browser console. **Only `fullName` and `description` are shown in the overview right now.** The tree is stored for later UI work.

If the URL is invalid, the form stays as it is. If either GitHub request fails or GitHub marks the tree response as truncated, `handleError()` logs the error; after the minimum loading time, the state becomes `error`, the loading bar goes away, and no overview is shown. A truncated tree is incomplete, so it is never stored as a successful result. There is currently no visible error message.
