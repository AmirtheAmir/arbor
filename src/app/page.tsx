"use client";

import { useState, type FormEvent } from "react";

type Repository = {
  name: string;
  owner: { login: string };
  description: string | null;
  language: string | null;
  default_branch: string;
  stargazers_count: number;
  html_url: string;
};

type RepositoryInfo = {
  name: string;
  owner: string;
  description: string | null;
  lang: string | null;
  defaultBranch: string;
  stars: number;
  url: string;
};

function parseRepositoryUrl(value: string) {
  try {
    const url = new URL(value.trim());
    // so in here we get the value with no spaces 
    const parts = url.pathname.split("/").filter(Boolean);
    // so in here it converts the url into "github.com" and "owner" by split to "/" and then by filtering it we remove the empty "" 

    if (
      url.protocol !== "https:" ||
      url.hostname.toLowerCase() !== "github.com" ||
      url.port ||
      url.search ||
      url.hash ||
      parts.length !== 2
    ) {
      return null;
    }

    const [owner, rawRepo] = parts;
    const repo = rawRepo.replace(/\.git$/i, "");

    if (!/^[a-z\d-]+$/i.test(owner) || !/^[a-z\d._-]+$/i.test(repo)) {
      return null;
    }

    return { owner, repo };
  } catch {
    return null;
  }
}

export default function Home() {
  const [input, setInput] = useState("");
  const [repository, setRepository] = useState<RepositoryInfo | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setRepository(null);

    const parsed = parseRepositoryUrl(input);
    if (!parsed) {
      setError("Enter a GitHub repository URL like https://github.com/owner/repo.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
        { headers: { Accept: "application/vnd.github+json" } },
      );

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Repository not found. Check the URL or make sure it is public.");
        }
        if (response.status === 403 || response.status === 429) {
          throw new Error("GitHub's API rate limit was reached. Please try again later.");
        }
        throw new Error(`GitHub request failed (${response.status}).`);
      }

      const data: Repository = await response.json();
      setRepository({
        name: data.name,
        owner: data.owner.login,
        description: data.description,
        lang: data.language,
        defaultBranch: data.default_branch,
        stars: data.stargazers_count,
        url: data.html_url,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not fetch the repository.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 py-16 text-zinc-100">
      <div className="w-full max-w-2xl space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">GitHub repository lookup</h1>
          <p className="text-zinc-400">Enter a public repository URL to see its details.</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="repository-url" className="sr-only">
            GitHub repository URL
          </label>
          <input
            id="repository-url"
            type="url"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="https://github.com/owner/repo"
            required
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 outline-none placeholder:text-zinc-500 focus:border-zinc-400"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-zinc-100 px-5 py-3 font-medium text-zinc-950 hover:bg-white disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? "Fetching..." : "Fetch repository"}
          </button>
        </form>

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

        {repository && (
          <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900 p-5 text-sm leading-6 text-zinc-200">
            <code>{JSON.stringify(repository, null, 2)}</code>
          </pre>
        )}
      </div>
    </main>
  );
}
