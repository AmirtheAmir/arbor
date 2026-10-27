"use client";

import { useState, type FormEvent } from "react";
import { RepositoryInputField } from "@/components/molecules/RepositoryInputField";
import type { VisualizeButtonState } from "@/components/atoms/VisualizeButton";
import { fetchRepository, parseGitHubRepositoryUrl } from "@/lib/github/fetchRepository";
import type { RepositoryData } from "@/types/repository";

const MINIMUM_LOADING_MS = 4000;

export function RepositoryInput() {
  const [url, setUrl] = useState("");
  const [repository, setRepository] = useState<RepositoryData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const buttonState: VisualizeButtonState = isLoading
    ? "loading"
    : repository
      ? "clear"
      : "default";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading || repository) return;

    const parsed = parseGitHubRepositoryUrl(url);
    if (!parsed) return;

    setRepository(null);
    setIsLoading(true);

    const startedAt = Date.now();
    let result: RepositoryData | null = null;

    try {
      result = await fetchRepository(parsed.owner, parsed.name);
    } catch (cause) {
      console.error("Could not fetch the repository:", cause);
    } finally {
      const remaining = MINIMUM_LOADING_MS - (Date.now() - startedAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
    }

    setRepository(result);
    setIsLoading(false);
  }

  function handleInputChange(value: string) {
    setUrl(value);
    setRepository(null);
  }

  function handleClear() {
    setUrl("");
    setRepository(null);
    setIsLoading(false);
  }

  return (
    <form onSubmit={handleSubmit} className="w-[min(420px,calc(100vw-96px))]">
      <RepositoryInputField
        value={url}
        onChange={handleInputChange}
        buttonState={buttonState}
        onClear={handleClear}
      />
      <span className="sr-only" aria-live="polite">
        {buttonState === "loading" ? "Loading repository" : repository ? `${repository.fullName} loaded` : ""}
      </span>
    </form>
  );
}
