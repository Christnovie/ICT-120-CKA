"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const gulp = require("gulp");
const browsersync = require("browser-sync").create();
const sass = require("sass");
const postcss = require("postcss");
const autoprefixer = require("autoprefixer");
const CleanCSS = require("clean-css");
const { minify } = require("terser");
const pkg = require("./package.json");

const banner = `/*!
 * Start Bootstrap - ${pkg.title} v${pkg.version} (${pkg.homepage})
 * Copyright 2013-${new Date().getFullYear()} ${pkg.author}
 * Licensed under ${pkg.license} (https://github.com/BlackrockDigital/${pkg.name}/blob/master/LICENSE)
 */
`;
const copies = [
  ["bootstrap/dist", "bootstrap"],
  ["@fortawesome/fontawesome-free/css", "fontawesome-free/css"],
  ["@fortawesome/fontawesome-free/webfonts", "fontawesome-free/webfonts"],
  ["jquery/dist", "jquery"],
  ["jquery.easing", "jquery-easing"]
];

function clean() {
  return Promise.all(["bootstrap", "fontawesome-free", "jquery-easing", "jquery"]
    .map(name => fs.rm(path.join("vendor", name), { recursive: true, force: true })));
}

async function modules() {
  for (const [source, dest] of copies) {
    await fs.cp(path.join("node_modules", source), path.join("vendor", dest), {
      recursive: true,
      filter: file => dest !== "jquery-easing" || file.endsWith(".js") || file === path.join("node_modules", source)
    });
  }
}

async function css() {
  for (const entry of await fs.readdir("scss", { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".scss") || entry.name.startsWith("_")) continue;
    const from = path.join(entry.parentPath, entry.name);
    const target = path.join("css", path.relative("scss", from).replace(/\.scss$/, ""));
    await fs.mkdir(path.dirname(target), { recursive: true });
    const compiled = await sass.compileAsync(from, { loadPaths: ["node_modules"], quietDeps: true });
    const result = await postcss([autoprefixer({ cascade: false })]).process(compiled.css, { from });
    const compressed = new CleanCSS().minify(result.css);
    if (compressed.errors.length) throw new Error(compressed.errors.join("\n"));
    await fs.writeFile(target + ".css", banner + result.css);
    await fs.writeFile(target + ".min.css", banner + compressed.styles);
  }
}

async function js() {
  for (const name of await fs.readdir("js")) {
    if (!name.endsWith(".js") || name.endsWith(".min.js")) continue;
    const file = path.join("js", name);
    const { code } = await minify(await fs.readFile(file, "utf8"));
    await fs.writeFile(file.replace(/\.js$/, ".min.js"), banner + code);
  }
}

function browserSync(done) {
  browsersync.init({ server: { baseDir: "." }, port: 3000, listen: "127.0.0.1", ui: false, open: false }, done);
}

function reload(done) {
  browsersync.reload();
  done();
}

function watchFiles(done) {
  gulp.watch("./scss/**/*", gulp.series(css, reload));
  gulp.watch(["./js/**/*", "!./js/**/*.min.js"], gulp.series(js, reload));
  gulp.watch(["./**/*.html", "!./node_modules/**"], reload);
  done();
}

const vendor = gulp.series(clean, modules);
const build = gulp.series(vendor, gulp.parallel(css, js));
exports.css = css;
exports.js = js;
exports.clean = clean;
exports.vendor = vendor;
exports.build = build;
exports.watch = gulp.series(build, gulp.parallel(watchFiles, browserSync));
exports.default = build;
