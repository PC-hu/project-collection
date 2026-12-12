import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const template = read("index.html");
const html = template.replace("/*__STYLE__*/", () => read("style.css")).replace("/*__NETWORK__*/", () => read("network.js")).replace("/*__APP__*/", () => read("lab.js"));
mkdirSync(new URL("dist/", import.meta.url), { recursive: true });
writeFileSync(new URL("dist/index.html", import.meta.url), html);
