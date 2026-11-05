import { createGunzip } from "node:zlib";
import { Readable, Transform, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  RepositoryArchiveExtractor,
  RepositoryArchiveLimitError,
} from "@/components/organisms/RepositoryInput/github/extractRepositoryArchive";
import type {
  ModuleAliasConfig,
  ModuleSourceFile,
} from "@/types/moduleRelationships";
import type { RepositoryData } from "@/types/repository";

// Separate limits cap the compressed download, requested files, and extracted data.
const MEBIBYTE = 1024 * 1024;
const MAX_ARCHIVE_BYTES = 32 * MEBIBYTE;
const MAX_SOURCE_FILES = 1000;
const ARCHIVE_TIMEOUT_MS = 30_000;

const extractionLimits = {
  maxUncompressedBytes: 128 * MEBIBYTE,
  maxExtractedBytes: 24 * MEBIBYTE,
  maxFileBytes: 2 * MEBIBYTE,
  maxEntries: 10_000,
};

/**
 * Downloads the default branch as a gzip-compressed tar archive and extracts
 * only the text paths needed for code/resource analysis plus a root alias config.
 * Streaming avoids holding the full archive in memory. The timeout and limits
 * bound work even when GitHub omits Content-Length or compression is extreme.
 */
export async function fetchRepositoryArchive(
  repository: Pick<RepositoryData, "owner" | "name" | "defaultBranch">,
  sourcePaths: Set<string>,
): Promise<{ sourceFiles: ModuleSourceFile[]; config?: ModuleAliasConfig }> {
  if (sourcePaths.size > MAX_SOURCE_FILES) {
    throw new RepositoryArchiveLimitError(
      "Repository exceeds the source-file count limit.",
    );
  }

  const ref = repository.defaultBranch
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  const url = `https://github.com/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/archive/refs/heads/${ref}.tar.gz`;
  // This creates a download URL using the repository owner, name, and default branch. https://github.com/example/my-app/archive/refs/heads/main.tar.gz
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ARCHIVE_TIMEOUT_MS);
  const extractor = new RepositoryArchiveExtractor(
    sourcePaths,
    extractionLimits,
  );

  try {
    const response = await fetch(url, { signal: controller.signal });
    //Download the archive, The signal allows Arbor to cancel the request if it takes too long.
    if (!response.ok || !response.body) {
      throw new Error(`GitHub archive download failed (${response.status}).`);
    }

    const contentLength = Number(response.headers.get("content-length"));
    if (contentLength > MAX_ARCHIVE_BYTES) {
      throw new RepositoryArchiveLimitError(
        "Repository archive exceeds the download-size limit.",
      );
    }

    let archiveBytes = 0;
    // Count actual compressed bytes because Content-Length may be absent or wrong.
    const countArchiveBytes = new Transform({
      // Passing the same chunk onward preserves streaming and backpressure.
      transform(chunk: Buffer, _encoding, callback) {
        archiveBytes += chunk.length;
        callback(
          archiveBytes > MAX_ARCHIVE_BYTES
            ? new RepositoryArchiveLimitError(
                "Repository archive exceeds the download-size limit.",
              )
            : null,
          chunk,
        );
      },
    });
    // Feed decompressed tar chunks to the stateful extractor as they arrive.
    const extract = new Writable({
      // Report parsing errors through the stream pipeline so it stops promptly.
      write(chunk: Buffer, _encoding, callback) {
        try {
          extractor.write(chunk);
          callback();
        } catch (error) {
          callback(error as Error);
        }
      },
    });

    await pipeline(
      Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
      countArchiveBytes,
      createGunzip(),
      extract,
      { signal: controller.signal },
    );
    // A successful pipeline means all chunks arrived; finish verifies the tar end.
    //Streaming, For example, if GitHub sends 64 KB of compressed data, Node.js can begin processing it while the rest is still downloading.
    return extractor.finish();
  } catch (error) {
    // Abort remaining network work and drop buffered source text on failure.
    controller.abort();
    extractor.release();
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
