const fs = require("node:fs");
const path = require("node:path");

const read = name => fs.readFileSync(path.join(__dirname, name), "utf8");
let page = read("index.html");
const fontLicenses = read("LICENSE-FONTS.txt");

for (const [tag, content] of [
  ['<link rel="stylesheet" href="editor-fonts.css">', "<style>\n/*\n" + fontLicenses + "*/\n" + read("editor-fonts.css") + "</style>"],
  ['<link rel="stylesheet" href="editor.css">', "<style>\n" + read("editor.css") + "</style>"],
  ['<script src="editor-assets.js"></script>', "<script>\n" + read("editor-assets.js") + "</script>"],
  ['<script src="editor.js"></script>', "<script>\n" + read("editor.js") + "</script>"]
]) {
  const first = page.indexOf(tag);
  if (first === -1 || page.indexOf(tag, first + tag.length) !== -1) {
    throw new Error("O index.html precisa ter uma referência única para " + tag);
  }
  page = page.replace(tag, () => content);
}

const output = path.join(__dirname, "Editor Stardew Valley.html");
fs.writeFileSync(output, page, "utf8");
console.log("Gerado: " + output);
