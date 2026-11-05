"use client";
import { useCallback, useState, type FormEvent } from "react";
import { LoadingBar } from "@/components/molecules/LoadingBar/LoadingBar";
import { RepositoryInputField } from "@/components/molecules/RepositoryInputField/RepositoryInputField";
import { RepositoryGraph } from "@/components/organisms/RepositoryGraph/RepositoryGraph";
import { RepositoryOverview } from "@/components/organisms/RepositoryOverview/RepositoryOverview";
import type { VisualizeButtonState } from "@/components/atoms/VisualizeButton";
import { parseGitHubRepositoryUrl } from "@/components/organisms/RepositoryInput/github/fetchRepository";
import { loadRepository } from "@/components/organisms/RepositoryInput/github/loadRepository";
import { REPOSITORY_PROGRESS } from "@/components/organisms/RepositoryInput/github/repositoryProgress";
import type { RepositoryInputState } from "@/types/repository";
import styles from "./RepositoryInput.module.css";

const INITIAL_STATE: RepositoryInputState = { status: "idle", url: "" };

export function RepositoryInput() {
  const [state, setState] = useState<RepositoryInputState>(INITIAL_STATE);
  const loading = state.status === "loading";
  const loadedRepository =
    state.status === "success" || state.status === "loading" ? state.loadedRepository ?? null : null;
  const progress = loading
    ? state.progress
    : state.status === "success"
      ? 100
      : 0;

  const buttonState: VisualizeButtonState = loading
    ? "loading"
    : loadedRepository
      ? "clear"
      : state.url.trim()
        ? "default"
        : "disabled";

  const handleGraphReady = useCallback(() => {
    setState((current) => current.status === "loading" && current.loadedRepository
      ? { status: "success", url: current.url, loadedRepository: current.loadedRepository }
      : current);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (state.status === "loading" || state.status === "success") return;

    const parsed = parseGitHubRepositoryUrl(state.url);
    if (!parsed) return;

    const submittedUrl = state.url;
    setState({ status: "loading", url: submittedUrl, progress: 0 });

    try {
      const loadedRepository = await loadRepository(parsed.owner, parsed.name, (stage) => {
        const nextProgress = Math.min(REPOSITORY_PROGRESS.details, REPOSITORY_PROGRESS[stage]);
        setState((current) => current.status === "loading" && current.url === submittedUrl && nextProgress > current.progress
          ? { ...current, progress: nextProgress }
          : current);
      });
      setState((current) => current.status === "loading" && current.url === submittedUrl
        ? { ...current, loadedRepository, progress: REPOSITORY_PROGRESS.details }
        : current);
    } catch {
      setState({ status: "error", url: submittedUrl });
    }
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
            {state.status === "success" && (
              <div className={`col-start-1 row-start-1 min-h-0 ${styles.overview}`}>
                <RepositoryOverview loadedRepository={state.loadedRepository} />
              </div>
            )}
          </div>
        )}
      </div>
      {loadedRepository && (
        <div aria-hidden={loading} className={`h-80 min-h-0 min-w-0 shrink-0 md:h-full md:flex-1 ${loading ? "opacity-0 pointer-events-none" : ""}`}>
          <RepositoryGraph
            fileClassification={loadedRepository.fileClassification}
            moduleRelationships={loadedRepository.moduleRelationships}
            onReady={handleGraphReady}
          />
        </div>
      )}
    </div>
  );
}
