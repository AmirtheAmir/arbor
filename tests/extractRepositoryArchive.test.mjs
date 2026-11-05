import assert from "node:assert/strict";
import test from "node:test";
import {
  RepositoryArchiveExtractor,
  RepositoryArchiveLimitError,
} from "../src/components/organisms/RepositoryInput/github/extractRepositoryArchive.ts";

const limits = {
  maxUncompressedBytes: 1024 * 1024,
  maxExtractedBytes: 1024,
  maxFileBytes: 512,
  maxEntries: 20,
};

function entry(path, content, type = "0") {
  const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
  const header = Buffer.alloc(512);
  header.write(path, 0, 100, "utf8");
  header.write(`${data.length.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
  header.write(type, 156, 1, "ascii");
  return Buffer.concat([header, data, Buffer.alloc((512 - data.length % 512) % 512)]);
}

function archive(...entries) {
  return Buffer.concat([...entries, Buffer.alloc(1024)]);
}

function paxPath(path) {
  let record = `0 path=${path}\n`;
  while (true) {
    const next = `${Buffer.byteLength(record)} path=${path}\n`;
    if (next === record) return record;
    record = next;
  }
}

test("extracts only selected source files and root alias config across chunk boundaries", () => {
  const tar = archive(
    entry("repo-hash/assets/image.png", Buffer.alloc(100)),
    entry("repo-hash/src/app/page.tsx", "export default function Page() {}"),
    entry("repo-hash/tsconfig.json", '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}'),
  );
  const extractor = new RepositoryArchiveExtractor(new Set(["src/app/page.tsx"]), limits);
  for (let offset = 0; offset < tar.length; offset += 37) {
    extractor.write(tar.subarray(offset, offset + 37));
  }

  assert.deepEqual(extractor.finish(), {
    sourceFiles: [{ path: "src/app/page.tsx", content: "export default function Page() {}" }],
    config: {
      path: "tsconfig.json",
      content: '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}',
    },
  });
});

test("uses PAX paths when an archive entry has an extended name", () => {
  const path = "repo-hash/src/components/Header.tsx";
  const extractor = new RepositoryArchiveExtractor(new Set(["src/components/Header.tsx"]), limits);
  const tar = archive(
    entry("repo-hash/PaxHeader", paxPath(path), "x"),
    entry("short-name", "export const Header = 1;"),
  );
  extractor.write(tar);
  assert.deepEqual(extractor.finish().sourceFiles, [
    { path: "src/components/Header.tsx", content: "export const Header = 1;" },
  ]);
});

test("rejects oversized selected files and too many entries", () => {
  const oversized = new RepositoryArchiveExtractor(new Set(["src/app/page.tsx"]), {
    ...limits,
    maxFileBytes: 4,
  });
  assert.throws(
    () => oversized.write(archive(entry("repo-hash/src/app/page.tsx", "large"))),
    RepositoryArchiveLimitError,
  );

  const tooMany = new RepositoryArchiveExtractor(new Set(["src/app/page.tsx"]), {
    ...limits,
    maxEntries: 1,
  });
  assert.throws(
    () => tooMany.write(archive(entry("repo-hash/", "", "5"), entry("repo-hash/src/app/page.tsx", "x"))),
    RepositoryArchiveLimitError,
  );
});

test("enforces extracted and total uncompressed size limits", () => {
  const extracted = new RepositoryArchiveExtractor(new Set(["src/a.ts", "src/b.ts"]), {
    ...limits,
    maxExtractedBytes: 5,
  });
  assert.throws(
    () => extracted.write(archive(entry("repo-hash/src/a.ts", "abc"), entry("repo-hash/src/b.ts", "def"))),
    RepositoryArchiveLimitError,
  );

  const uncompressed = new RepositoryArchiveExtractor(new Set(), {
    ...limits,
    maxUncompressedBytes: 511,
  });
  assert.throws(() => uncompressed.write(archive(entry("repo-hash/", "", "5"))), RepositoryArchiveLimitError);
});

test("rejects an incomplete archive instead of returning partial analysis input", () => {
  const extractor = new RepositoryArchiveExtractor(new Set(["src/app/page.tsx"]), limits);
  extractor.write(entry("repo-hash/src/app/page.tsx", "export default 1;"));
  assert.throws(() => extractor.finish(), /incomplete/);
});
