"use client";
// This page runs in the browser so it can respond to form input.

import { useState, type FormEvent } from "react";
import type { ImportRelationship } from "@/lib/analysis/repository";
import type { DetectedTechnology } from "@/lib/analysis/techStack";
import type { RepositoryInfo } from "@/types/repository-details";
import type { RepositoryFile } from "@/types/repository-entry";

// A successful API response has the details and file tree together.
type RepositoryResult = {
  repository: RepositoryInfo;
  files: RepositoryFile[];
  truncated: boolean;
  hasPackageJson: boolean;
  techStack: DetectedTechnology[];
  connections: ImportRelationship[];
};

// Turn file paths into an indented list of names.
function formatFileTree(files: RepositoryFile[]) {
  return files.map((file) => {
    const parts = file.path.split("/");
    const name = parts[parts.length - 1];
    const indent = "  ".repeat(parts.length - 1);
    const suffix = file.type === "folder" ? "/" : file.type === "submodule" ? " (submodule)" : "";
    return `${indent}${name}${suffix}`;
  }).join("\n");
}

export default function Home() {
  // Keep track of the input, result, error, and loading state.
  const [input, setInput] = useState("");
  const [result, setResult] = useState<RepositoryResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Stop the form from reloading the page and clear the old result.
    event.preventDefault();
    setError("");
    setResult(null);

    setLoading(true);

    try {
      // Ask our API route to look up the URL. Encoding keeps it safe in the query string.
      const response = await fetch(`/api/repository?url=${encodeURIComponent(input)}`);
      // The API returns either the details and files or an error message.
      const data: RepositoryResult | { error: string } = await response.json();

      // Show the API's message when the lookup fails.
      if (!response.ok) {
        throw new Error("error" in data ? data.error : "Could not fetch the repository.");
      }

      setResult(data as RepositoryResult);
    } catch (caught) {
      // Also show errors if the request itself fails.
      setError(caught instanceof Error ? caught.message : "Could not fetch the repository.");
    } finally {
      // Re-enable the button when the request finishes.
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 py-16 text-zinc-100">
      <div className="w-full max-w-7xl space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">GitHub repository lookup</h1>
          <p className="text-zinc-400">Enter a public repository URL to see its details, files, connections, and tech stack.</p>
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

        {/* Show an error only when there is one. */}
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

        {/* Show the three results side by side on wide screens. */}
        {result && (
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 p-5">
              <h2 className="mb-3 text-lg font-medium">Repository details</h2>
              <pre className="overflow-x-auto text-sm leading-6 text-zinc-200">
                <code>{JSON.stringify(result.repository, null, 2)}</code>
              </pre>
              <h3 className="mb-3 mt-6 text-base font-medium">Connections ({result.connections.length})</h3>
              {result.connections.length === 0 ? (
                <p className="text-sm text-zinc-400">No imports found.</p>
              ) : (
                <ul className="max-h-96 space-y-3 overflow-auto text-sm text-zinc-200">
                  {result.connections.map((connection) => (
                    <li key={`${connection.source}:${connection.specifier}`} className="break-all border-b border-zinc-800 pb-3 last:border-0">
                      <span>{connection.source} → {connection.target}</span>
                      {connection.target !== connection.specifier && (
                        <span className="block text-zinc-500">import: {connection.specifier}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 p-5">
              <h2 className="mb-3 text-lg font-medium">File tree</h2>
              {/* GitHub may shorten the list for very large repositories. */}
              {result.truncated && <p className="mb-3 text-amber-300">GitHub shortened this file tree.</p>}
              {result.files.length === 0 ? (
                <p className="text-zinc-400">No files found.</p>
              ) : (
                <pre className="max-h-96 overflow-auto text-sm leading-6 text-zinc-200">
                  <code>{formatFileTree(result.files)}</code>
                </pre>
              )}
            </section>
            <section className="min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 p-5">
              <h2 className="mb-3 text-lg font-medium">Tech stack</h2>
              {/* Show each technology with the clue that identified it. */}
              {result.techStack.length === 0 ? (
                <p className="text-zinc-400">No supported technologies found.</p>
              ) : (
                <ul className="space-y-4">
                  {result.techStack.map((technology) => (
                    <li key={technology.name}>
                      <p className="font-medium">{technology.name}</p>
                      <ul className="mt-1 text-sm text-zinc-400">
                        {technology.evidence.map((clue) => <li key={clue}>{clue}</li>)}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
              {!result.hasPackageJson && (
                <p className="mt-4 text-sm text-zinc-500">No root package.json found; checked file names only.</p>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
