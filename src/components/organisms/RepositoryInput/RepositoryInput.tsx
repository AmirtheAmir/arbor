"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { LoadingBar } from "@/components/molecules/LoadingBar/LoadingBar";
import { RepositoryInputField } from "@/components/molecules/RepositoryInputField/RepositoryInputField";
import { RepositoryTitle } from "@/components/molecules/RepositoryTitle/RepositoryTitle";
import { RepositoryGraph } from "@/components/organisms/RepositoryGraph/RepositoryGraph";
import { RepositoryOverview } from "@/components/organisms/RepositoryOverview/RepositoryOverview";
import { ClearConfirmationModal } from "@/components/organisms/ClearConfirmationModal/ClearConfirmationModal";
import type { VisualizeButtonState } from "@/components/atoms/VisualizeButton";
import { parseGitHubRepositoryUrl } from "@/components/organisms/RepositoryInput/github/fetchRepository";
import { loadRepository } from "@/components/organisms/RepositoryInput/github/loadRepository";
import { REPOSITORY_PROGRESS } from "@/components/organisms/RepositoryInput/github/repositoryProgress";
import type { RepositoryInputState } from "@/types/repository";
import { soundManager } from "@/lib/audio/soundManager";
import styles from "./RepositoryInput.module.css";

const INITIAL_STATE: RepositoryInputState = { status: "idle", url: "" };

gsap.registerPlugin(useGSAP);

export function RepositoryInput() {
  const [state, setState] = useState<RepositoryInputState>(INITIAL_STATE);
  const [clearConfirmationOpen, setClearConfirmationOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const loadingContainer = useRef<HTMLDivElement>(null);
  const overview = useRef<HTMLDivElement>(null);
  const completionTimeline = useRef<gsap.core.Timeline | null>(null);
  const requestId = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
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
    setState((current) => current.status === "loading" && current.loadedRepository && current.progress < REPOSITORY_PROGRESS.graph
      ? { ...current, progress: REPOSITORY_PROGRESS.graph }
      : current);
  }, []);

  useEffect(() => () => {
    requestId.current += 1;
    activeRequest.current?.abort();
  }, []);

  const { contextSafe } = useGSAP(() => {
    if (state.status === "success" && overview.current) {
      soundManager.play("overviewAppear");
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      gsap.fromTo(overview.current, { opacity: 0 }, {
        opacity: 1,
        duration: reducedMotion ? 0 : 0.3,
        ease: "power2.out",
      });
    }
    return () => {
      soundManager.stop("overviewAppear");
      completionTimeline.current?.kill();
      completionTimeline.current = null;
    };
  }, { dependencies: [state.status], scope: container, revertOnUpdate: true });

  const handleLoadingComplete = useCallback(() => {
    contextSafe(() => {
      if (!loadingContainer.current || completionTimeline.current) return;
      const completedRequest = requestId.current;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      completionTimeline.current = gsap.timeline({
        onComplete: () => {
          if (requestId.current !== completedRequest) return;
          setState((current) => current.status === "loading" && current.loadedRepository && current.progress === REPOSITORY_PROGRESS.graph
            ? { status: "success", url: current.url, loadedRepository: current.loadedRepository }
            : current);
        },
      }).to(loadingContainer.current, {
        opacity: 0,
        duration: reducedMotion ? 0 : 0.3,
        ease: "power2.out",
      }, 0.4);
    })();
  }, [contextSafe]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (state.status === "loading" || state.status === "success") return;

    const parsed = parseGitHubRepositoryUrl(state.url);
    if (!parsed) return;

    const submittedUrl = state.url;
    const submittedRequest = ++requestId.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setState({ status: "loading", url: submittedUrl, progress: 0 });

    try {
      const loadedRepository = await loadRepository(parsed.owner, parsed.name, (stage) => {
        const nextProgress = Math.min(REPOSITORY_PROGRESS.details, REPOSITORY_PROGRESS[stage]);
        setState((current) => requestId.current === submittedRequest && current.status === "loading" && current.url === submittedUrl && nextProgress > current.progress
          ? { ...current, progress: nextProgress }
          : current);
      }, controller.signal);
      setState((current) => requestId.current === submittedRequest && current.status === "loading" && current.url === submittedUrl
        ? { ...current, loadedRepository, progress: REPOSITORY_PROGRESS.details }
        : current);
    } catch {
      if (requestId.current === submittedRequest) setState({ status: "error", url: submittedUrl });
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }

  function handleInputChange(value: string) {
    activeRequest.current?.abort();
    requestId.current += 1;
    setState({ status: "idle", url: value });
  }

  function handleClear() {
    activeRequest.current?.abort();
    setClearConfirmationOpen(false);
    requestId.current += 1;
    setState(INITIAL_STATE);
    container.current?.querySelector<HTMLInputElement>("#repository-url")?.focus();
  }

  function handleClearRequest() {
    if (clearConfirmationOpen) return;
    soundManager.play("confirmation");
    setClearConfirmationOpen(true);
  }

  return (
    <div ref={container} className="flex h-full min-h-0 w-full flex-col gap-3 md:flex-row">
      <div className="flex min-h-0 w-full flex-1 flex-col md:w-[min(445px,calc(100vw-48px))] md:shrink-0 md:flex-none">
        <RepositoryTitle />
        <form onSubmit={handleSubmit} className="mt-1 shrink-0">
          <RepositoryInputField
            value={state.url}
            onChange={handleInputChange}
            buttonState={buttonState}
            onClear={handleClearRequest}
          />
        </form>
        {(loading || loadedRepository) && (
          <div className="mt-3 grid min-h-0 flex-1">
            {loading && (
              <div ref={loadingContainer} className="col-start-1 row-start-1">
                <LoadingBar progress={progress} onComplete={handleLoadingComplete} />
              </div>
            )}
            {state.status === "success" && (
              <div ref={overview} className={`col-start-1 row-start-1 min-h-0 ${styles.overview}`}>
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
      {clearConfirmationOpen && (
        <ClearConfirmationModal
          onConfirm={handleClear}
          onCancel={() => setClearConfirmationOpen(false)}
        />
      )}
    </div>
  );
}
