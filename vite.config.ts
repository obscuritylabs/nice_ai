import { execFileSync, spawnSync } from "node:child_process";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const cwd = import.meta.dirname;
const history = spawnSync("git", ["rev-parse", "--is-shallow-repository"], { cwd, encoding: "utf8" });

function releaseFor(paths: string[]) {
  if (history.status !== 0 || history.stdout.trim() !== "false") return null;

  const [commit, commitDate] = execFileSync("git", [
    "log", "--first-parent", "-1", "--format=%H%n%cI", "HEAD", "--", ...paths,
  ], { cwd, encoding: "utf8" }).trim().split("\n");
  if (!commitDate) return null;

  const timestamp = new Date(commitDate).toISOString();
  const date = timestamp.slice(0, 10).replaceAll("-", "");
  const time = timestamp.slice(11, 19).replaceAll(":", "");
  return { version: `${date}.${time}-${commit.slice(0, 12)}`, timestamp };
}

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  define: {
    __RELEASES__: JSON.stringify({
      app: releaseFor(["index.html", "web", "public", "package.json", "package-lock.json",
        "tsconfig.json", "vite.config.ts", "scripts/build_data.py"]),
      data: releaseFor(["data"]),
    }),
  },
});
