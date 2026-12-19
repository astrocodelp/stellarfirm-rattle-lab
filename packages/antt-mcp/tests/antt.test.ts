import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveWorkspacePath, runAntt } from "../src/antt.js";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "antt-mcp-"));
  tempDirs.push(dir);
  return dir;
}

describe("runAntt", () => {
  it("captures stdout, stderr, and the exit code", async () => {
    const result = await runAntt(
      ["-e", "console.log('out'); console.error('err'); process.exit(3)"],
      { bin: process.execPath }
    );

    expect(result.stdout).toContain("out");
    expect(result.stderr).toContain("err");
    expect(result.exitCode).toBe(3);
    expect(result.timedOut).toBe(false);
    expect(result.command[0]).toBe(process.execPath);
  });

  it("kills a process that exceeds the timeout", async () => {
    const result = await runAntt(["-e", "setTimeout(() => {}, 10_000)"], {
      bin: process.execPath,
      timeoutMs: 100
    });

    expect(result.timedOut).toBe(true);
    expect(result.exitCode).not.toBe(0);
  });

  it("reports a missing executable", async () => {
    await expect(
      runAntt(["--version"], { bin: "/definitely/not/a/real/antt" })
    ).rejects.toThrow(/could not start/i);
  });
});

describe("resolveWorkspacePath", () => {
  it("resolves an existing path inside the workspace", async () => {
    const root = await tempDir();
    const file = path.join(root, "Lib.antt");
    await writeFile(file, "total : 1 ≡ 1\ntotal = refl\n");

    await expect(resolveWorkspacePath(root, "Lib.antt")).resolves.toBe(
      await realpath(file)
    );
  });

  it("rejects a path outside the workspace", async () => {
    const root = await tempDir();

    await expect(resolveWorkspacePath(root, "../outside")).rejects.toThrow(
      /outside the workspace/i
    );
  });
});
