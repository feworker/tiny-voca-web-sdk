import { build } from "esbuild";
import { readFile, writeFile, mkdir, cp, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { readGGUF } from "./vendor/tiny-voca/tiny-voca.js";
const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("./", import.meta.url));
const dist = resolve(root, "dist");
const packageMeta = JSON.parse(await readFile(resolve(root,"package.json"),"utf8"));
await mkdir(dist, { recursive: true });
const worker = await build({ entryPoints: [resolve(root, "src/worker.js")], bundle: true, write: false, metafile: true, format: "iife", minify: true, target: "es2022" });
const common = { metafile: true, bundle: true, minify: true, target: "es2022", define: { __WORKER_SOURCE__: JSON.stringify(worker.outputFiles[0].text) } };
await build({ ...common, entryPoints: [resolve(root, "src/sdk.js")], outfile: resolve(dist, "tiny-voca.esm.js"), format: "esm" });
await build({ ...common, entryPoints: [resolve(root, "src/sdk.js")], outfile: resolve(dist, "tiny-voca.js"), format: "iife", globalName: "TinyVocaWeb" });
const app = await build({ ...common, entryPoints: [resolve(root, "src/main.tsx")], write: false, format: "iife", define: { ...common.define, "process.env.NODE_ENV": '"production"' } });
const css = execFileSync(process.execPath, [require.resolve("tailwindcss/lib/cli.js"), "-c", "tailwind.config.cjs", "-i", "src/styles.css", "--minify"], { cwd: root, encoding: "utf8" });
const model = await readFile(resolve(root, "models/tiny-voca.gguf"));
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><style>:root{--primary:245 66% 49%;color:hsl(var(--primary))}@media(prefers-color-scheme:dark){:root{--primary:245 90% 78%}}</style><path d="M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4"/></svg>`;
const bootstrap = `(()=>{try{let m=localStorage.getItem('tiny-voca-web.theme');if(!['light','dark','system'].includes(m))m='system';document.documentElement.classList.toggle('dark',m==='dark'||m==='system'&&matchMedia('(prefers-color-scheme:dark)').matches)}catch{document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme:dark)').matches)}})();`;
let html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; worker-src blob:; media-src blob:; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>浏览器语音 · Tiny-voca</title><link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(favicon)}"><script>${bootstrap}</script><style>${css}</style></head><body><div id="root"></div><script id="tiny-voca-model" type="application/octet-stream">${model.toString("base64")}</script><script>${app.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>`;
await cp(resolve(root, "src/sdk.d.ts"), resolve(dist, "tiny-voca.d.ts"));
await cp(resolve(root, "models/tiny-voca.gguf"), resolve(dist, "tiny-voca.gguf"));
await cp(resolve(root, "models/tiny-voca-f3.gguf"), resolve(dist, "tiny-voca-f3.gguf"));
await cp(resolve(root, "models/F3.json"), resolve(dist, "F3.json"));
await cp(resolve(root, "LICENSE"), resolve(dist, "LICENSE"));
await cp(resolve(root, "README.md"), resolve(dist, "README.md"));
await cp(resolve(root, "docs/VERIFICATION.md"), resolve(dist, "VERIFICATION.md"));
await cp(resolve(root, "NOTICE"), resolve(dist, "NOTICE"));
await cp(resolve(root, "UPSTREAM.json"), resolve(dist, "UPSTREAM.json"));
await cp(resolve(root, "docs"), resolve(dist, "docs"), { recursive:true });
await mkdir(resolve(dist, "licenses"), { recursive: true });
await cp(resolve(root,"licenses"),resolve(dist,"licenses"),{recursive:true});
const gguf = readGGUF(model.buffer.slice(model.byteOffset, model.byteOffset + model.byteLength));
for (const name of ["LICENSE.cmudict", "LICENSE.homograph-data"]) await writeFile(resolve(dist, "licenses", name), gguf.files[`phonemizer/${name}`]);
// Preserve licenses for libraries actually bundled into the interface.
const packageRoots = new Map();
for (const input of Object.keys(app.metafile.inputs)) {
  const absolute = resolve(root,input), marker = absolute.lastIndexOf("/node_modules/");
  if (marker < 0) continue;
  const parts = absolute.slice(marker + 14).split("/");
  const name = parts[0].startsWith("@") ? parts.slice(0,2).join("/") : parts[0];
  packageRoots.set(name,absolute.slice(0,marker+14)+name);
}
packageRoots.set("tailwindcss",resolve(require.resolve("tailwindcss/package.json"),".."));
const thirdParty = ["# Bundled interface dependency notices", "", "The standalone SDK has no third-party runtime library dependencies. These libraries are bundled into the standalone interface and keep their own licenses.", ""];
for (const [name,folder] of [...packageRoots].sort(([a],[b])=>a.localeCompare(b))) {
  const meta = JSON.parse(await readFile(resolve(folder,"package.json"),"utf8"));
  const target = `licenses/npm/${name.replaceAll("/","__")}`;
  let licenseFolder = folder;
  let licenseFiles = (await readdir(folder)).filter(file=>/^(?:licen[sc]e(?:\.|$)|copying(?:\.|$)|copyright)/i.test(file));
  if (!licenseFiles.length) {
    licenseFolder = resolve(root,target);
    try { licenseFiles = (await readdir(licenseFolder)).filter(file=>/^(?:licen[sc]e(?:\.|$)|copying(?:\.|$)|copyright)/i.test(file)); } catch {}
  }
  if (!licenseFiles.length) throw new Error(`Missing bundled dependency license: ${name}`);
  await mkdir(resolve(dist,target),{recursive:true});
  thirdParty.push(`## ${name} ${meta.version}`, "", `Declared license: ${meta.license || "see license files"}`, "");
  for (const file of licenseFiles) { await cp(resolve(licenseFolder,file),resolve(dist,target,file)); thirdParty.push(`- [${file}](${target}/${file})`); }
  thirdParty.push("");
}
await writeFile(resolve(dist,"THIRD_PARTY_NOTICES.md"),thirdParty.join("\n"));
const inlineLicenses = { license:await readFile(resolve(dist,"LICENSE"),"utf8"), notice:await readFile(resolve(dist,"NOTICE"),"utf8"), thirdParty:{} };
async function collectLicenses(folder) {
  for (const entry of await readdir(folder,{withFileTypes:true})) {
    const path=resolve(folder,entry.name);
    if (entry.isDirectory()) await collectLicenses(path);
    else if (entry.isFile()) inlineLicenses.thirdParty[path.slice(dist.length+1)] = await readFile(path,"utf8");
  }
}
await collectLicenses(resolve(dist,"licenses"));
html = html.replace("</body>", `<script id="tiny-voca-licenses" type="application/json">${JSON.stringify(inlineLicenses).replaceAll("<","\\u003c")}</script></body>`);
await writeFile(resolve(dist,"tiny-voca-offline.html"),html);

await writeFile(resolve(dist, "package.json"), JSON.stringify({ name: "tiny-voca-web-sdk", version: packageMeta.version, description: packageMeta.description, repository: packageMeta.repository, homepage: packageMeta.homepage, bugs: packageMeta.bugs, type: "module", license: "Apache-2.0", main: "./tiny-voca.esm.js", module: "./tiny-voca.esm.js", types: "./tiny-voca.d.ts", exports: { ".": { types: "./tiny-voca.d.ts", import: "./tiny-voca.esm.js", default: "./tiny-voca.esm.js" }, "./global": "./tiny-voca.js", "./model": "./tiny-voca.gguf", "./model/f3": "./tiny-voca-f3.gguf" }, files: ["*.js", "*.d.ts", "*.gguf", "F3.json", "*.html", "README.md", "VERIFICATION.md", "THIRD_PARTY_NOTICES.md", "UPSTREAM.json", "docs/", "LICENSE", "NOTICE", "licenses/"] }, null, 2));
console.log(`Browser SDK and standalone HTML built: ${dist} (${(Buffer.byteLength(html)/1e6).toFixed(2)} MB HTML)`);
