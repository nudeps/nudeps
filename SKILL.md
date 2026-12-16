---
name: nudeps
description: "Use in any project with nudeps in package.json, or with a nudeps.js, client_modules/ or importmap.js: adding, importing or removing npm packages, linking a package's CSS, fonts or images, loading the import map, configuring or deploying. nudeps copies packages into a local folder and generates an import map, with no bundler. The folder and map names are configurable."
---

# nudeps — Bundler-Free Dependency Management

Read the nudeps config file (default `nudeps.js`, configurable via `--config`) and the flags on `nudeps` commands in package.json scripts before assuming directory or file names. Below, `[dir]` stands for the `dir` option (default `client_modules`) and `[map]` for the `map` option (default `importmap.js`). A package can have its own `dir` (see Conditional overrides).

## Referencing package files

Each package lands in a **versioned** folder, `[dir]/<name>@<version>/`. That folder name changes on every update, and `package.json` ranges allow updates. So a path with a version in it works today and silently 404s after a routine `npm update`. Never write `[dir]/<name>@<version>/…` by hand, and never copy one out of `[map]`.

- **JavaScript**: import by bare specifier, `import { computePosition } from "@floating-ui/dom"`. The import map resolves it to the right version.
- **Everything else** (CSS, fonts, images, icons, `@font-face` and `url()` in CSS, `<link>`, `<img>`): use the **unversioned alias**, `[dir]/<install name>/<path inside the package>`. The install name is the key in package.json `dependencies`. It differs from the package name only for npm aliases. nudeps creates the alias as a symlink to the versioned folder and moves it on every update:

    ```html
    <!-- open-props is an example package. client_modules/open-props -> client_modules/open-props@1.7.23 -->
    <link rel="stylesheet" href="/client_modules/open-props/open-props.min.css" />
    ```

    The official demo uses this pattern: https://github.com/nudeps/nudeps-demos/tree/main/open-props

URLs start at `root` (see Deploy), not always at the folder nudeps runs in. With `root: "dist"` and `dir: "dist/client_modules"`, the URL is `/client_modules/…`.

Before you write an alias path, check that the alias exists: `ls -la [dir]` shows it as `<install name> -> <name>@<version>`. Scoped packages sit one level down: `ls -la [dir]/@scope`. The alias can be missing or elsewhere:

- `alias: false` turns it off, globally or for one package. Re-enable it for one package with `overrides: { "<name>": { alias: true } }`.
- A string `alias` puts it at a custom path relative to `dir`. `"../open-props"` places it one level above `dir`.
- With duplicates at different versions, only the top-level copy in `node_modules` gets the alias.

## Adding and removing packages

- **Browser packages go in `dependencies`, not `devDependencies`.** nudeps installs only production `dependencies`. A browser library in `devDependencies` gets no map entry and no warning, unless the project's own package.json `main`/`exports` entry imports it.
- `npx nudeps install` (one-time setup) adds two npm hooks to package.json (with a `pre`/`post` prefix if the name is taken): `dependencies` (fires after `npm install <pkg>` / `npm uninstall <pkg>`) and `prepare` (fires on bare `npm install`). With these hooks, **don't run nudeps after `npm install` or `npm uninstall`**: it already ran. Don't edit or remove these hook scripts either. Run `npx nudeps` yourself only when no hook fires: after you edit the nudeps config, after you change imports in the project's code while `prune` is on, or in a project without the hooks.
- **During `npm install <pkg>`, nudeps' warnings are hidden.** npm 11 runs the `dependencies` hook without showing its output. To see them, add `--foreground-scripts`, or check the result: a JS package's specifier appears in `[map]`, and a CSS-only package's alias appears in `[dir]`.
- `npx nudeps --init` forces a full regeneration (clears caches).

## Loading the map

Include the map **before any module scripts**, as a classic script:

```html
<script src="/importmap.js"></script>
<script type="module" src="app.js"></script>
```

- `type="module"` on the map script needs the `module: true` option. It also needs support for multiple import maps, because a module script runs deferred, so other modules may start loading before the map exists: Chrome and Edge 133+, Safari 18.4+, Firefox 162+ (MDN compat key `html.elements.script.type.importmap.multiple_import_maps`). Older browsers accept only one import map, before any module loads. Use it only if the project's browser target is at or above those versions.
- One map serves every page of a multi-page site, at any depth. The script rebases addresses against its own URL, not the page's. A root-relative URL to `[map]` works from every page.

## Generated files — do not edit

`[dir]`, `[map]` and `.nudeps/` (cache) are generated. Edits to them are lost: `[map]` on the next run, a package folder on its next update or `--init`. `[dir]` and `.nudeps/` contain their own `.gitignore`. `[map]` does not, and it is safe to commit.

## CJS packages

Don't guess whether a package is CJS. If `cjs-browser-shim` appears in `[map]`, nudeps found CommonJS packages. `npx nudeps --init` names the direct dependencies among them in its log. Import those through the shim:

```js
import { require } from "cjs-browser-shim";
const { createElement } = require("react");
```

If the `cjs` option is `false` and you need a CJS package, set it to `true` and run `npx nudeps`.

## `prune` and `mode: "prod"`

`prune` (also set by `mode: "prod"`) keeps only the specifiers reachable from the project's own entry point: the `main` or `exports` field in package.json. With neither, and no root `index.js`, the pruned map is empty, with no warning. A `require()` with a literal specifier counts as an import. A computed one (`require(name)`) does not, so mark that package `include: "force"` (see Conditional overrides).

## Deploy

`[dir]` is gitignored, so the host must run `npm install` or `npm ci`, which fires the nudeps hooks.

- `root` is the folder the host serves as `/` (default: the npm workspace root, or the project root). Redirect URLs are built from it. Set it only when the host serves a different folder: `[dir]` inside a build output (`root: "dist"`), or a project deployed as a subfolder of a larger site. nudeps.dev builds each demo with `npx nudeps --root=../..`, so their redirects land in the site's root `_redirects`. Callbacks in the `hooks` config option (nudeps lifecycle callbacks such as `create-aliases-end`, not npm scripts) read it as `this.root`. Write them as `function`, not arrows.
- **Vercel** installs only when there is a build step. `npx nudeps install` adds `"build": "nudeps"` when it detects Vercel (`vercel.json` or `.vercel/project.json`). Otherwise run `npx nudeps install --host vercel`.
- **Cloudflare Pages** installs only with a build command set in the project's build settings (e.g. `npx nudeps`). It ignores the package.json `build` script. It fails the whole deploy on a symlink that points outside the output directory, and local dependencies are symlinked by default. Set `symlink: false` to copy them.
- **Netlify** does not serve symlinks. nudeps writes redirect rules for aliases to `_redirects` in `root`, so alias URLs still work if `root` is the publish directory.
- **GitHub Pages** serves alias URLs: it publishes each symlink as a copy of its target. A deploy from a branch (no Actions build) serves nothing nudeps writes until `[dir]` and `[map]` are committed: delete `[dir]/.gitignore` first (`--init` and `npx nudeps install` recreate it), and add `.nojekyll`, or Jekyll drops files whose names start with `_`.

When a build step clears or fills the output folder (e.g. an SSG that wipes `dist/`), don't point `dir` and `map` into that folder from `nudeps.js`: the npm hooks would write into a folder the build deletes. Run nudeps from a build script after the build instead (see Programmatic API).

## Config

The config file uses ES module syntax: `export default { ... }`. Unknown options and invalid top-level values throw. In an `overrides` rule that names packages, values other than `include` are not checked, so a wrong value there passes silently.

| Option             | Default             | Description                                                                                                                                                                                                                                                    |
| ------------------ | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `host`             | Auto-detected       | Deploy host adapter: `"netlify"`, `"vercel"`, `"amplify"`, `"cloudflare"`, `"gitHubPages"`                                                                                                                                                                     |
| `mode`             | —                   | Active mode, tested by override rules with `mode` matchers. Built-in: `"dev"` symlinks packages instead of copying; `"prod"` copies them, prunes, and minifies the map script                                                                                  |
| `terse`            | `false`             | Lightly minify the map script. `mode: "prod"` turns it on                                                                                                                                                                                                      |
| `symlink`          | Local deps only     | Symlink packages into `dir` instead of copying (see Deploy). Unrelated to aliases, which are always symlinks                                                                                                                                                   |
| `preserveSymlinks` | `false`             | Copy symlinks inside a package as symlinks, instead of copying what they point to. Per-package overridable                                                                                                                                                     |
| `imports`          | —                   | Import map entries merged into the generated map (`{ specifier: path }`, path relative to the map file; `undefined` deletes). In a package rule, paths are package-relative                                                                                    |
| `ignore`           | Dotfiles, lockfiles | File globs (package-relative) to skip when copying, added to the defaults                                                                                                                                                                                      |
| `subpaths`         | `"split"`           | How the map lists a package's subpaths: `"split"` gives each used subpath its own entry, `"combined"` merges them into one `"pkg/"` entry inside scopes, `"both"` also at the top level. Merging shrinks the map but can map paths the package does not export |

Options explained elsewhere on this page: `dir` and `map` (top), `alias` (Referencing package files), `module` (Loading the map), `cjs` (CJS packages), `prune` (its own section), `root` and `hooks` (Deploy), `overrides` (Conditional overrides), `wireLocalDeps` (Local dependencies). Full reference: https://nudeps.dev/config/

### Conditional overrides

The `overrides` option holds rules that apply options to some packages, to some modes, or to both. Dictionary form for the common case (each key is one exact name or install name):

```js
export default {
	overrides: {
		"open-props": { alias: "../open-props" }, // one level above dir
		"@vue/shared": { include: true }, // a transitive dependency the project imports directly
		vue: { include: "force" }, // install AND survive prune
		"@netlify/blobs": { include: false }, // server-only: keep out of direct installs
	},
};
```

A package in `dependencies` needs no `include: true`. Under `prune`, it needs `"force"` unless the entry point imports it.

Array form for patterns, versions, and modes — matchers are exact strings (semver ranges for `version`), regexes, predicates, or any-of arrays; multiple matcher fields AND together:

```js
export default {
	overrides: [
		{ installName: /^@types\//, include: false },
		{ mode: "dev", name: "leaflet", symlink: false }, // copy leaflet even in dev mode
	],
};
```

- **`include: false` only stops a direct install.** The package still lands in the map when another mapped package imports it, or when the project's `main`/`exports` entry does.
- In the array form, `include: true` and `"force"` need `name` or `installName` set to exact strings, or arrays of them: nudeps must know what to install. `include: false` also accepts a regex or a predicate.

## Local dependencies and workspaces

- `npm install ../other-repo` works, and nudeps symlinks it. The local dep needs no nudeps of its own, only `"dependencies": "npx nudeps dependents"` in its `package.json`. With `wireLocalDeps: true`, nudeps adds that hook for you. Unset, it warns instead of editing another repo's `package.json`.
- npm workspaces work. `npx nudeps install` in a workspace child also adds hooks to the workspace root, and the root's hook regenerates each child's map. The child's own run during `npm install` skips on purpose: the root's hook covers it.

## Programmatic API

For build scripts that need nudeps as a step. Accepts the same options as the config file:

```js
import nudeps from "nudeps";
let run = await nudeps({ prune: true }); // null when the run was skipped (workspace child, mid-install)
let { dir, map } = run?.config ?? {};
```

Read `config` instead of guessing paths. Pass `defaults` to suggest values the user's own config still wins over. `nudeps()` runs the whole job in one call. The `Nudeps` class splits it for tools that need more control: `prepare()` resolves the config and the map without writing, `write()` writes the files, and `info()`/`warn()`/`error()` can be overridden to redirect output. For example, a build that clears or fills the output folder can prepare, run, then write. There, set `root` to the output folder, and `dir` and `map` to paths inside it:

```js
import { Nudeps } from "nudeps";
let nudeps = new Nudeps({
	defaults: { dir: "dist/client_modules", map: "dist/importmap.js", root: "dist" },
});
await nudeps.prepare(); // resolves config and map, writes nothing outside .nudeps/
// nudeps.config is known here
await build(); // e.g. an SSG that clears or fills dist/
await nudeps.write();
```

Each instance runs once: create a new one per build in watch mode. Unlike `nudeps()`, the class never skips a mid-install run, so use it in build scripts, not npm hooks. See https://nudeps.dev/api/

## Other pitfalls

- **Web Workers ignore the import map**, so bare specifiers fail there. This is a platform limit: don't try to fix it in nudeps.
- **Unsupported package managers**: only npm is officially supported. nudeps reads `node_modules/.package-lock.json`, which other package managers may not produce.
- **A specifier fails to resolve at runtime**: check that the package is in `dependencies` and that the specifier is in `[map]`, then run `npx nudeps`. See https://nudeps.dev/troubleshooting/
