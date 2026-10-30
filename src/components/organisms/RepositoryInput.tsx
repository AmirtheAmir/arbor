"use client";
import { useEffect, useState, type FormEvent } from "react";
import { LoadingBar } from "@/components/molecules/LoadingBar";
import { RepositoryInputField } from "@/components/molecules/RepositoryInputField";
import { RepositoryOverview } from "@/components/organisms/RepositoryOverview";
import type { VisualizeButtonState } from "@/components/atoms/VisualizeButton";
import { parseGitHubRepositoryUrl } from "@/lib/github/fetchRepository";
import { loadRepository } from "@/lib/github/loadRepository";
import { handleClear, handleError } from "@/lib/github/repositoryStateHandlers";
import type { RepositoryInputState } from "@/types/repository";
import styles from "./RepositoryInput.module.css";

const MINIMUM_LOADING_MS = 3000;
const PROGRESS_STEP = 5;

export function RepositoryInput() {
  const [state, setState] = useState<RepositoryInputState>(handleClear);
  const loading = state.status === "loading";
  const loadedRepository =
    state.status === "success" ? state.loadedRepository : null;
  const repository =
    loadedRepository?.repository ?? null;
  const progress = loading
    ? state.progress
    : state.status === "success"
      ? 100
      : 0;
  const startedAt = loading ? state.startedAt : null;

  const buttonState: VisualizeButtonState = loading
    ? "loading"
    : repository
      ? "clear"
      : "default";

  useEffect(() => {
    if (startedAt === null) return;

    const updateProgress = () => {
      const elapsed = Date.now() - startedAt;
      const steps = Math.floor(
        (elapsed / MINIMUM_LOADING_MS) * (100 / PROGRESS_STEP),
      );
      const nextProgress = Math.min(100, steps * PROGRESS_STEP);
      setState((current) =>
        current.status === "loading" &&
        current.startedAt === startedAt &&
        current.progress !== nextProgress
          ? { ...current, progress: nextProgress }
          : current,
      );
    };

    updateProgress();
    const interval = window.setInterval(updateProgress, 50);
    return () => window.clearInterval(interval);
  }, [startedAt]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (state.status === "loading" || state.status === "success") return;

    const parsed = parseGitHubRepositoryUrl(state.url);
    if (!parsed) return;

    const submittedUrl = state.url;
    const startedAt = Date.now();
    setState({ status: "loading", url: submittedUrl, startedAt, progress: 0 });

    let outcome: RepositoryInputState;

    try {
      const loadedRepository = await loadRepository(parsed.owner, parsed.name);
      outcome = { status: "success", url: submittedUrl, loadedRepository };
    } catch (cause) {
      outcome = handleError(submittedUrl, cause);
    } finally {
      const remaining = MINIMUM_LOADING_MS - (Date.now() - startedAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
    }

    setState(outcome);
  }

  function handleInputChange(value: string) {
    setState({ status: "idle", url: value });
  }

  return (
    <div className="flex h-full min-h-0 w-[min(445px,calc(100vw-96px))] flex-col">
      <h1 className="shrink-0 font-h1 uppercase text-text-primary">Arbor</h1>
      <form onSubmit={handleSubmit} className="mt-4 shrink-0">
        <RepositoryInputField
          value={state.url}
          onChange={handleInputChange}
          buttonState={buttonState}
          onClear={() => setState(handleClear())}
        />
      </form>
      {(loading || repository) && (
        <div className="mt-8 grid min-h-0 flex-1">
          <div
            aria-hidden={!loading}
            className={`col-start-1 row-start-1 ${loading ? "opacity-100" : "opacity-0"} transition-opacity duration-300`}
          >
            <LoadingBar progress={progress} />
          </div>
          {loadedRepository && (
            <div className={`col-start-1 row-start-1 min-h-0 ${styles.overview}`}>
              <RepositoryOverview loadedRepository={loadedRepository} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
