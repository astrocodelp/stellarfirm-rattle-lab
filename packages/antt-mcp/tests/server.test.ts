import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { chmod, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(here, "..", "src", "index.ts");
const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "antt-mcp-server-"));
  tempDirs.push(root);
  await writeFile(path.join(root, "Lib.antt"), "total : 1 ≡ 1\ntotal = refl\n");
  const fake = path.join(root, "fake-antt");
  await writeFile(
    fake,
    `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === "--version") console.log("antt 0.0.0-test");
else if (args[0] === "check") { console.error("checked " + args.at(-1)); console.log("accepted"); }
else { console.error("unexpected: " + args.join(" ")); process.exit(2); }
`
  );
  await chmod(fake, 0o755);
  return { root, fake };
}

describe("antt MCP server", () => {
  it("lists tools and calls antt_check over stdio", async () => {
    const { root, fake } = await fixture();
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const transport = new StdioClientTransport({
      command: "npx",
      args: ["tsx", serverPath],
      cwd: path.join(here, ".."),
      env: { ...process.env, ANTT_BIN: fake, ANTT_WORKSPACE_ROOT: root },
      stderr: "pipe"
    });

    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name)).toContain("antt_check");
      expect(tools.map((tool) => tool.name)).toContain("antt_info");

      const result = await client.callTool({
        name: "antt_check",
        arguments: { path: "Lib.antt" }
      });
      const text = result.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n");

      expect(text).toContain("accepted");
      expect(text).toContain("checked");
      expect(result.isError).not.toBe(true);
    } finally {
      await client.close();
    }
  }, 20_000);

  it("starts when launched through a symlink, as npm installs it", async () => {
    const { root, fake } = await fixture();
    const link = path.join(here, "..", "src", `bin-link-${process.pid}.ts`);
    await symlink(serverPath, link);
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const transport = new StdioClientTransport({
      command: "npx",
      args: ["tsx", link],
      cwd: path.join(here, ".."),
      env: { ...process.env, ANTT_BIN: fake, ANTT_WORKSPACE_ROOT: root },
      stderr: "pipe"
    });

    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name)).toContain("antt_check");
    } finally {
      await client.close();
      await rm(link, { force: true });
    }
  }, 20_000);
});
