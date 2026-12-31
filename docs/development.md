# Working on LineNumberDeco

Everything below runs from a clone of the repository. The extension source is `src/`, and two self-contained harnesses live beside it in `smoke/` and `ui-test/`, each with its own `package.json` and lockfile.

## Install the toolchain

| Tool | Version | Where it is used |
| --- | --- | --- |
| pnpm | 11.22.0 | `packageManager` in every `package.json` |
| Node.js | 22 | the extension: build, unit tests, packaging, release |
| Node.js | 22 or 25 | the `ui-test/` harness (CI runs it on 22, local runs are proven on 25) |

Install the root dependencies with `pnpm install`. Each harness is installed separately from its own directory.

## Build and run the unit tests

```bash
pnpm test
```

The `test` script runs `pretest` first, which is `pnpm run clean && pnpm run compile && pnpm run lint` — `rimraf ./out`, then the steps of `compile`, then `eslint src --ext ts`. It then launches `node ./out/test/runTest.js`, which downloads a VS Code build and runs the Mocha suite inside it, in two windows one after the other. The first opens no folder and runs every test outside `src/test/workspace/`. The second opens a new empty folder and runs the tests in `src/test/workspace/`, which write to Workspace settings; it does not start when a test in the first fails. Compiled JavaScript lands in `out/`, so `out/test/` holds the suite, `out/generated/generated.js` the command table the extension imports at runtime, and `out/generated/webviewAssets.js` the bundled panel script and stylesheet.

`compile` is `pnpm run compile:unminified && node scripts/minify-out.mjs`, and `compile:unminified` is `node scripts/bundle-webview.mjs && tsc -p src/webview --noEmit && tsc -p ./`. The bundling step runs esbuild over `src/webview/panel.ts` and `src/webview/panel.css` and writes `src/generated/webviewAssets.ts`, which `src/panelHtml.ts` imports. That file is gitignored and produced by the build, so it has to exist before either tsc pass. The first pass typechecks the webview against DOM types under `src/webview/tsconfig.json` and emits nothing; the second builds the extension itself.

`scripts/minify-out.mjs` then minifies each module under `out/` and `out/generated/` in place with esbuild, leaving `out/test/` readable. Each module stays its own file, because tests import modules such as `out/panel.js` and have to share their state with the running extension. esbuild reads tsc's source maps and writes ones that still point at `src/`. `src/test/minified.test.ts` checks that the modules the extension host loaded are minified, so the rest of the suite runs against the code that ships.

`pnpm watch` runs `tsc -watch -p ./` alone, so it re-emits the extension but does not re-bundle. An edit to `src/webview/panel.ts` or `src/webview/panel.css` reaches the panel only after a `pnpm compile`.

On Linux the suite needs a display; CI runs it as `xvfb-run -a pnpm test`.

Which test pins which action of a user, and which actions no test pins, is tabled in [user-actions.md](user-actions.md).

Some cases use `Given`, `When` and `Then` scenarios in feature files under `src/test/features/`. A feature file runs only when a test file beside the others, such as `src/test/switchCommandsForUser.test.ts`, passes its path and the step definitions to `describeFeature`; for a file the reader in `src/test/features/gherkin.ts` accepts, `pnpm test` runs each scenario in the first window as one Mocha test named for the scenario, with no extra package to install. The test file holds the definitions, with one pattern per kind of sentence matched against the whole step text after the keyword, and `And` and `But` inherit the preceding step's keyword. The reader accepts a `Feature:` line, free text under it, `Scenario:` lines, steps beginning with `Given`, `When`, `Then`, `And` or `But`, blank lines and comment lines beginning with `#`. The reader refuses the whole file if it contains any other Gherkin, including backgrounds, scenario outlines, examples, rules, tags, doc strings and data tables, or if any scenario lacks a `Then`; none of its scenarios run, and the file produces one failing test named for the file with the line number in its failure message. If a step matches no definition or more than one under its keyword, only that scenario fails, before any of its steps run. To add a case, write the scenario in the feature file using the wording of the existing steps, and add a definition only for a sentence that has none under its keyword.

To compile without testing, run `pnpm compile`. `pnpm package` is an alias for the compile step that `vsce` calls through `vscode:prepublish`.

## Measure test coverage

```bash
pnpm coverage
```

`coverage` runs the same suite as `test` under c8, built with `compile:unminified` so that each source line keeps a line of its own to be counted against; the minify checks are pending in that run. c8 sets `NODE_V8_COVERAGE`, VS Code passes it down to the extension host, and the host writes V8's coverage when it exits; c8 then maps `out/*.js` back to `src/*.ts` through the source maps. It prints a table per file and writes an HTML report to `coverage/index.html`. `.c8rc.json` decides which files count.

The panel's browser script under `src/webview/` runs in a webview, not in the extension host, so it is left out rather than reported as uncovered. The suite itself, and the generated and generator code under `src/generated/` and `src/generater/`, are left out as well.

A line that follows an `await` which rejects reads as uncovered even though the call ran.

The `% Funcs` column does not count every function. `src/extension.ts` passes more than a dozen arrow callbacks to VS Code, the column counts four of them, and the bodies of the callbacks no test fires show up only in `Uncovered Line #s`. Read missed functions from the lines, not from that column.

## Regenerate the reference documents

```bash
pnpm generate
```

This runs `src/generater/fromPackageJson.ts`, which reads the `contributes` block of `package.json` and rewrites three files: `src/generated/generated.ts`, the command wrapper class the extension imports, and the tables in `docs/commands.md` and `docs/settings.md`. Running it twice in a row changes nothing the second time, so a clean `git diff` after a run means the transcriptions are current.

`src/test/docs.test.ts` binds the two documents to the manifest in both directions: a contributed command or configuration key missing from its table fails, and so does a table row naming an id the manifest no longer has. Run `pnpm generate` after touching `contributes` or the suite goes red.

## Click the settings panel

The `ui-test/` harness drives a real VS Code desktop with vscode-extension-tester and clicks the settings webview. Unit tests mock the webview away, so click semantics only exist here.

1. Package the extension from the repository root with `pnpm exec vsce package --no-dependencies`. A `.vsix` appears in the root.
2. Install and compile the harness: `cd ui-test`, `pnpm install`, `pnpm run compile`. TypeScript from `ui-test/src/` lands in `ui-test/out/`.
3. Download the driven editor: `pnpm exec extest get-vscode --storage .resources --code_version 1.135.0` and `pnpm exec extest get-chromedriver --storage .resources --code_version 1.135.0`. Both land in `ui-test/.resources/`. ExTester 8.27 supports VS Code 1.135.0 to 1.137.0, and a newer stable fails on locators it does not know.
4. Install the packaged extension into the throwaway instance: `pnpm run install-vsix ../line-number-deco-<version>.vsix`. It goes to `ui-test/.test-extensions/`, never to your own VS Code.
5. Run the clicks with `pnpm run run-tests`, under `xvfb-run -a` on Linux.

`.github/workflows/ui-test.yml` does the same on every pull request against `main` and on every push to it. It retries the click step once, because a webview iframe can arrive a frame late, and it uploads `ui-test/.resources/screenshots` on failure.

## Smoke-test a packaged VSIX

The `smoke/` harness asks two questions of a built `.vsix`, and the release pipeline runs both.

`node smoke/inspect-vsix.js <unzipped-dir> <expected-version>` reads an unzipped VSIX without starting VS Code. It checks that `extension.vsixmanifest` and `[Content_Types].xml` survived, that `extension/package.json` carries the expected version with name `line-number-deco` and publisher `ShortArrow`, that the file named by `main` exists and is not empty, that `out/generated/generated.js` shipped, and that nothing under `src/`, `out/test/`, `out/generater/`, `smoke/`, `.github/` or `node_modules/` leaked in alongside `pnpm-lock.yaml`, `pnpm-workspace.yaml` and `yarn.lock`.

`node smoke/run.js --expect-version <X.Y.Z> [--vsix <path>]` downloads VS Code, creates an empty profile under the system temp directory, installs the VSIX into it when `--vsix` is given, and loads a tiny host extension that asserts the real thing. That host checks the extension was loaded from the smoke extensions directory rather than anywhere else, that its version matches, that `activate()` resolves and leaves it active, and that its four rainbow commands are registered. It exits 0 on success, 1 on a failed assertion and 2 when the harness produced no result at all.

CI runs `run.js` twice: once without `--vsix` as a negative control that must exit 1, then once with the artifact. Without the negative control a green smoke run would prove nothing, because the assertions could be passing against a locally present copy of the extension.

## Record a change

A pull request that changes what a user sees, or clears a dependency advisory, adds one line to the `## Unreleased` section at the end of `CHANGELOG.md` in the same pull request. The line says what the user notices, not which files changed. Changes that touch only tests, CI or documentation get no line.

## Cut a release

Releases are driven by a signed `v*` tag pushed to `main`; `.github/workflows/release.yml` does the rest in five jobs.

Before tagging, rename the `## Unreleased` heading at the end of `CHANGELOG.md` to `## X.Y.Z`, the same version as `package.json`, and add an empty `## Unreleased` section only when the next change lands.

1. `test` runs on ubuntu, windows and macos. It first fails the release if the tag's `X.Y.Z` disagrees with `version` in `package.json`, then fails it if `CHANGELOG.md` has no `## X.Y.Z` heading or still has `## Unreleased` (a pre-release tag skips this), then refuses a version number either registry already carries, then runs `pnpm test`.
2. `build` packages the artifact with `pnpm exec vsce package --no-dependencies` and uploads the `.vsix`.
3. `smoke` checks out only `smoke/` — sparse, so no other copy of the extension exists on the runner — and runs the structural check, the negative control and the activation smoke against the uploaded artifact.
4. `release` attests build provenance for the `.vsix` through Sigstore, then creates the GitHub Release with generated notes and the artifact attached.
5. `publish-marketplace` publishes to Open VSX, and to the VS Code Marketplace only when a Marketplace credential is configured.

The burned-version guard in step 1 queries `vsce show ShortArrow.line-number-deco` and `https://open-vsx.org/api/shortarrow/line-number-deco/<version>`. A published version number can never be reused, so a hit is a hard failure; an unreachable registry only warns, so that a store outage cannot block a GitHub release.

A tag with a suffix, such as `v0.0.10-beta.1`, is a pre-release: the same checks run, the GitHub Release is marked pre-release, the burned-version guard is skipped because the base version is reused on purpose, and nothing is published to a registry. `[skip publish]` in the tagged commit's message also opts a release out of the registry step.

Open VSX publishing authenticates with the `OVSX_PAT` repository secret. No Marketplace credential is configured, so the Marketplace step is skipped and the release is uploaded there by hand:

1. Download the `.vsix` from the GitHub Release with `gh release download vX.Y.Z --pattern "*.vsix"`.
2. Check that the workflow built it with `gh attestation verify line-number-deco-X.Y.Z.vsix --repo ShortArrow/line_number_deco`.
3. On https://marketplace.visualstudio.com/manage/publishers/shortarrow, choose Update in the menu of `line-number-deco` and upload the `.vsix`.
4. Once the Marketplace has verified it, the version on https://marketplace.visualstudio.com/items?itemName=ShortArrow.line-number-deco reads `X.Y.Z`.

Open VSX answers 404 for a new version for a minute or two after it is published; check `https://open-vsx.org/api/shortarrow/line-number-deco/X.Y.Z` again before treating it as missing. With no credential configured at all, the job skips itself and the GitHub Release still happens.

To publish a release that already exists — a registry added after the tag was cut, or a credential configured later — run `.github/workflows/publish.yml` by `workflow_dispatch` with the tag and a registry choice. It downloads the released `.vsix` and publishes it; nothing is rebuilt.
