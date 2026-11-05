"use client";
import { useEffect, useState, type FormEvent } from "react";
import { LoadingBar } from "@/components/molecules/LoadingBar/LoadingBar";
import { RepositoryInputField } from "@/components/molecules/RepositoryInputField/RepositoryInputField";
import { RepositoryGraph } from "@/components/organisms/RepositoryGraph/RepositoryGraph";
import { RepositoryOverview } from "@/components/organisms/RepositoryOverview/RepositoryOverview";
import type { VisualizeButtonState } from "@/components/atoms/VisualizeButton";
import { parseGitHubRepositoryUrl } from "@/components/organisms/RepositoryInput/github/fetchRepository";
import { loadRepository } from "@/components/organisms/RepositoryInput/github/loadRepository";
import type { RepositoryInputState } from "@/types/repository";
import styles from "./RepositoryInput.module.css";

const MINIMUM_LOADING_MS = 3000;
const PROGRESS_STEP = 5;
const INITIAL_STATE: RepositoryInputState = { status: "idle", url: "" };

export function RepositoryInput() {
  const [state, setState] = useState<RepositoryInputState>(INITIAL_STATE);
  const loading = state.status === "loading";
  const loadedRepository =
    state.status === "success" ? state.loadedRepository : null;
  const progress = loading
    ? state.progress
    : state.status === "success"
      ? 100
      : 0;
  const startedAt = loading ? state.startedAt : null;

  const buttonState: VisualizeButtonState = loading
    ? "loading"
    : loadedRepository
      ? "clear"
      : state.url.trim()
        ? "default"
        : "disabled";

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
    } catch {
      outcome = { status: "error", url: submittedUrl };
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
    <div className="flex h-full min-h-0 w-full flex-col gap-3 md:flex-row">
      <div className="flex min-h-0 w-full flex-1 flex-col md:w-[min(445px,calc(100vw-48px))] md:shrink-0 md:flex-none">
        <h1 className="shrink-0 font-h1 uppercase text-text-primary">Arbor</h1>
        <form onSubmit={handleSubmit} className="mt-1 shrink-0">
          <RepositoryInputField
            value={state.url}
            onChange={handleInputChange}
            buttonState={buttonState}
            onClear={() => setState(INITIAL_STATE)}
          />
        </form>
        {(loading || loadedRepository) && (
          <div className="mt-3 grid min-h-0 flex-1">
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
      {loadedRepository && (
        <div className="h-80 min-h-0 min-w-0 shrink-0 md:h-full md:flex-1">
          <RepositoryGraph
            fileClassification={loadedRepository.fileClassification}
            moduleRelationships={loadedRepository.moduleRelationships}
          />
        </div>
      )}
    </div>
  );
}
