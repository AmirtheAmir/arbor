"use client";

// This component handles typing and form events in the browser, so it needs to run on the client.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LoadingBar } from "@/components/molecules/LoadingBar";
import { RepositoryInputField } from "@/components/molecules/RepositoryInputField";
import { RepositoryOverview } from "@/components/organisms/RepositoryOverview";
import type { VisualizeButtonState } from "@/components/atoms/VisualizeButton";
import { fetchRepository, parseGitHubRepositoryUrl } from "@/lib/github/fetchRepository";
import type { RepositoryData } from "@/types/repository";
import styles from "./RepositoryInput.module.css";

// Keep the loading state visible for at least three seconds, even if GitHub responds sooner.
const MINIMUM_LOADING_MS = 3000;
const PROGRESS_STEP = 5;

export function RepositoryInput() {
  // React state remembers these values between renders. A null repository means none is loaded.
  const [url, setUrl] = useState("");
  const [repository, setRepository] = useState<RepositoryData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const loadingStartedAt = useRef<number | null>(null);

  // The same button shows a loading state, a clear action, or the normal submit action.
  const buttonState: VisualizeButtonState = isLoading
    ? "loading"
    : repository
      ? "clear"
      : "default";

  // Each five-percent step reveals one bar; all 20 steps finish in three seconds.
  useEffect(() => {
    if (!isLoading || loadingStartedAt.current === null) return;

    const updateProgress = () => {
      const elapsed = Date.now() - loadingStartedAt.current!;
      const steps = Math.floor((elapsed / MINIMUM_LOADING_MS) * (100 / PROGRESS_STEP));
      setProgress(Math.min(100, steps * PROGRESS_STEP));
    };

    updateProgress();
    const interval = window.setInterval(updateProgress, 50);
    return () => window.clearInterval(interval);
  }, [isLoading]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Handle the form in React instead of letting the browser reload the page.
    event.preventDefault();
    // Ignore another submit while a request runs or while a repository is already loaded.
    if (isLoading || repository) return;

    // Only request a repository when the input is a valid GitHub repository URL.
    const parsed = parseGitHubRepositoryUrl(url);
    if (!parsed) return;

    // Clear any old result and record when loading began.
    setRepository(null);
    setProgress(0);
    const startedAt = Date.now();
    loadingStartedAt.current = startedAt;
    setIsLoading(true);

    // Keep the result separate until the request and minimum loading time are done.
    let result: RepositoryData | null = null;

    try {
      result = await fetchRepository(parsed.owner, parsed.name);
    } catch (cause) {
      // A failed request leaves result as null; log the error so it can be investigated.
      console.error("Could not fetch the repository:", cause);
    } finally {
      // Wait out any time left in the three-second minimum, whether the request worked or failed.
      const remaining = MINIMUM_LOADING_MS - (Date.now() - startedAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
    }

    // Save the fetched data (or null after an error), then return the button to its next state.
    setProgress(result ? 100 : 0);
    setRepository(result);
    setIsLoading(false);
  }

  function handleInputChange(value: string) {
    // A changed URL should no longer be associated with the previous repository.
    setUrl(value);
    setRepository(null);
  }

  function handleClear() {
    // Reset the form so the user can enter another repository URL.
    setUrl("");
    setRepository(null);
    setIsLoading(false);
    setProgress(0);
    loadingStartedAt.current = null;
  }

  return (
    <div className="w-[min(355px,calc(100vw-96px))]">
      <form onSubmit={handleSubmit}>
        {/* The field handles its own display; this component passes it the current values and actions. */}
        <RepositoryInputField
          value={url}
          onChange={handleInputChange}
          buttonState={buttonState}
          onClear={handleClear}
        />
      </form>
      {(isLoading || repository) && (
        <div className="mt-4 grid">
          <div
            aria-hidden={!isLoading}
            className={`col-start-1 row-start-1 transition-opacity duration-300 ${isLoading ? "opacity-100" : "opacity-0"}`}
          >
            <LoadingBar progress={progress} />
          </div>
          {repository && (
            <div className={`${styles.overview} col-start-1 row-start-1`}>
              <RepositoryOverview repository={repository} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
