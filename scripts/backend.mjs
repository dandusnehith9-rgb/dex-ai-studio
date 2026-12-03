import { build } from "esbuild";
import { builtinModules } from "node:module";
for (const name of ["index", "preload"]) {
  await build({
    entryPoints: [`desktop/${name}.ts`],
    outfile: `dist/main/${name}.cjs`,
    platform: "node",
    format: "cjs",
    target: "node24",
    bundle: true,
    external: [
      "electron",
      "node-pty",
      "pdf-parse",
      ...builtinModules.map((x) => `node:${x}`),
    ],
    logLevel: "info",
  });
}
