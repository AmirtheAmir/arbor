import type {
  ModuleAliasConfig,
  ModuleSourceFile,
} from "@/types/moduleRelationships";

// Tar headers and entry padding are aligned to 512-byte blocks.
const TAR_BLOCK_SIZE = 512;
// PAX and GNU long-name records are kept only to identify the following entry.
const MAX_METADATA_BYTES = 16 * 1024;

/** Resource bounds supplied by the archive downloader. */
export interface ArchiveExtractionLimits {
  maxUncompressedBytes: number;
  maxExtractedBytes: number;
  maxFileBytes: number;
  maxEntries: number;
}

/** Distinguishes a resource-limit failure from malformed archive data. */
export class RepositoryArchiveLimitError extends Error {}

type EntryKind = "source" | "config" | "pax" | "long-name" | null;

/**
 * Incrementally reads a tar stream and retains only requested analysis text files
 * and root tsconfig/jsconfig text. Chunk boundaries can split headers or files,
 * so fields below track the current entry until enough bytes have arrived.
 */
export class RepositoryArchiveExtractor {
  private readonly sourcePaths: Set<string>;
  private readonly limits: ArchiveExtractionLimits;
  // Current tar header and the number of header bytes received so far.
  private readonly header = Buffer.alloc(TAR_BLOCK_SIZE);
  private headerBytes = 0;
  // Entry data and padding are consumed separately before the next header.
  private remainingBytes = 0;
  private paddingBytes = 0;
  private entryKind: EntryKind = null;
  private entryPath = "";
  private entryBuffer: Buffer | null = null;
  private entryBytes = 0;
  // Track whole-stream, retained-data, and entry-count limits independently.
  private totalBytes = 0;
  private extractedBytes = 0;
  private entryCount = 0;
  private nextPath: string | null = null;
  private ended = false;
  private sourceFiles: ModuleSourceFile[] = [];
  private configFiles = new Map<string, string>();
  private readonly foundSourcePaths = new Set<string>();

  /** Stores the paths to keep and the caller's resource limits for each write. */
  constructor(sourcePaths: Set<string>, limits: ArchiveExtractionLimits) {
    this.sourcePaths = sourcePaths;
    this.limits = limits;
  }

  /**
   * Consumes a decompressed tar chunk. The loop resumes whichever part of an
   entry was incomplete: file data, block padding, or the next 512-byte header.
   * Bytes for unrelated files are skipped instead of being buffered.
   */
  write(chunk: Buffer): void {
    this.totalBytes += chunk.length;
    if (this.totalBytes > this.limits.maxUncompressedBytes) {
      throw new RepositoryArchiveLimitError(
        "Repository archive exceeds the uncompressed size limit.",
      );
    }

    let offset = 0;
    while (offset < chunk.length && !this.ended) {
      if (this.remainingBytes > 0) {
        const length = Math.min(this.remainingBytes, chunk.length - offset);
        if (this.entryBuffer) {
          chunk.copy(
            this.entryBuffer,
            this.entryBytes,
            offset,
            offset + length,
          );
          this.entryBytes += length;
        }
        this.remainingBytes -= length;
        offset += length;
        if (this.remainingBytes === 0) this.finishEntry();
      } else if (this.paddingBytes > 0) {
        const length = Math.min(this.paddingBytes, chunk.length - offset);
        this.paddingBytes -= length;
        offset += length;
      } else {
        const length = Math.min(
          TAR_BLOCK_SIZE - this.headerBytes,
          chunk.length - offset,
        );
        chunk.copy(this.header, this.headerBytes, offset, offset + length);
        this.headerBytes += length;
        offset += length;
        if (this.headerBytes === TAR_BLOCK_SIZE) {
          this.readHeader();
          this.headerBytes = 0;
        }
      }
    }
  }

  /**
   * Verifies the archive ended and every requested path was found, then hands
   * retained files to the caller. Root tsconfig takes priority over jsconfig
   * because TypeScript settings should define aliases when both are present.
   */
  finish(): { sourceFiles: ModuleSourceFile[]; config?: ModuleAliasConfig } {
    if (!this.ended || this.remainingBytes !== 0 || this.headerBytes !== 0) {
      throw new Error("Repository archive is incomplete.");
    }

    if (this.foundSourcePaths.size !== this.sourcePaths.size) {
      const missing = [...this.sourcePaths].find(
        (path) => !this.foundSourcePaths.has(path),
      );
      throw new Error(`Repository archive is missing ${missing}.`);
    }

    const configPath = this.configFiles.has("tsconfig.json")
      ? "tsconfig.json"
      : this.configFiles.has("jsconfig.json")
        ? "jsconfig.json"
        : null;
    const config = configPath
      ? { path: configPath, content: this.configFiles.get(configPath)! }
      : undefined;
    const sourceFiles = this.sourceFiles;
    this.sourceFiles = [];
    this.configFiles.clear();
    return { sourceFiles, config };
  }

  /** Clears retained contents after a failed download or extraction. */
  release(): void {
    for (const file of this.sourceFiles) file.content = "";
    this.sourceFiles = [];
    this.configFiles.clear();
    this.entryBuffer = null;
  }

  /**
   * Parses one tar header, validates its octal size, and decides whether the
   * following entry needs buffering. The first path component is GitHub's
   * archive root; removing it restores repository-relative paths.
   */
  private readHeader(): void {
    if (this.header.every((byte) => byte === 0)) {
      this.ended = true;
      return;
    }

    this.entryCount += 1;
    if (this.entryCount > this.limits.maxEntries) {
      throw new RepositoryArchiveLimitError(
        "Repository archive exceeds the file-count limit.",
      );
    }

    const sizeText = this.readString(124, 12).trim();
    if (!/^[0-7]+$/.test(sizeText)) {
      throw new Error("Repository archive has an invalid file size.");
    }
    const size = Number.parseInt(sizeText, 8);
    if (!Number.isSafeInteger(size) || size < 0) {
      throw new Error("Repository archive has an invalid file size.");
    }

    const prefix = this.readString(345, 155);
    const name = this.readString(0, 100);
    const archivePath = this.nextPath ?? (prefix ? `${prefix}/${name}` : name);
    const type = String.fromCharCode(this.header[156]);
    this.nextPath = null;
    this.entryKind = null;
    this.entryPath = "";
    this.entryBuffer = null;
    this.entryBytes = 0;

    if (type === "x" || type === "L") {
      // These metadata entries supply the path of the next regular file.
      if (size > MAX_METADATA_BYTES) {
        throw new RepositoryArchiveLimitError(
          "Repository archive metadata exceeds the size limit.",
        );
      }
      this.entryKind = type === "x" ? "pax" : "long-name";
      this.entryBuffer = Buffer.alloc(size);
    } else if (type === "0" || type === "\0") {
      const slash = archivePath.indexOf("/");
      const path = slash === -1 ? "" : archivePath.slice(slash + 1);
      if (this.sourcePaths.has(path) && !this.foundSourcePaths.has(path)) {
        this.entryKind = "source";
        this.entryPath = path;
      } else if (path === "tsconfig.json" || path === "jsconfig.json") {
        this.entryKind = "config";
        this.entryPath = path;
      }

      if (this.entryKind) {
        if (size > this.limits.maxFileBytes) {
          throw new RepositoryArchiveLimitError(
            `Repository source file exceeds the size limit: ${path}.`,
          );
        }
        this.extractedBytes += size;
        if (this.extractedBytes > this.limits.maxExtractedBytes) {
          throw new RepositoryArchiveLimitError(
            "Repository source files exceed the extracted-size limit.",
          );
        }
        this.entryBuffer = Buffer.alloc(size);
      }
    }

    this.remainingBytes = size;
    // Tar rounds each entry's data up to a complete block.
    this.paddingBytes =
      (TAR_BLOCK_SIZE - (size % TAR_BLOCK_SIZE)) % TAR_BLOCK_SIZE;
    if (size === 0) this.finishEntry();
  }

  /** Decodes a kept entry or records a long path for the next header. */
  private finishEntry(): void {
    if (this.entryBuffer) {
      const content = new TextDecoder().decode(this.entryBuffer);
      if (this.entryKind === "source") {
        this.sourceFiles.push({ path: this.entryPath, content });
        this.foundSourcePaths.add(this.entryPath);
      } else if (this.entryKind === "config") {
        this.configFiles.set(this.entryPath, content);
      } else if (this.entryKind === "pax") {
        this.nextPath =
          /(?:^|\n)\d+ path=([^\n]*)\n/.exec(content)?.[1] ?? null;
      } else if (this.entryKind === "long-name") {
        this.nextPath = content.split("\0", 1)[0].trimEnd();
      }
    }

    this.entryBuffer = null;
    this.entryKind = null;
    this.entryPath = "";
    this.entryBytes = 0;
  }

  /** Reads a null-terminated string field from the current tar header. */
  private readString(offset: number, length: number): string {
    return this.header
      .subarray(offset, offset + length)
      .toString("utf8")
      .split("\0", 1)[0];
  }
}
