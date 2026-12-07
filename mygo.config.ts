import { defineConfig } from "mygo-cli";

export default defineConfig({
  name: "ChromaGrid",
  identifier: "com.chromagrid.studio",
  version: "1.0.0",
  devUrl: "http://localhost:5179",
  devCommand: "bun run dev:web",
  buildCommand: "bun run build:web",
  frontendDist: "dist",
  bindings: "src/mygo.ts",
  out: "build",
});
