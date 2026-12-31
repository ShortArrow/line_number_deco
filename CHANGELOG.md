# Change Log

All notable changes to the "ShortArrow.line-number-deco" extension will be documented in this file.

## 0.0.1

- Initial release

## 0.0.2

- Add color option

## 0.0.3

- Add rainbow color

## 0.0.4

- Add rainbow commands

## 0.0.5

- Add color update commands

## 0.0.6

- Fix typo Extension Commands name
  - `line-number-doco.enableRelativeLineNumbersGlobal` -> `line-number-deco.enableRelativeLineNumbersGlobal`
  - `line-number-doco.disableRelativeLineNumbersGlobal` -> `line-number-deco.disableRelativeLineNumbersGlobal`
  - `line-number-doco.enableRelativeLineNumbers` -> `line-number-deco.enableRelativeLineNumbers`
  - `line-number-doco.disableRelativeLineNumbers` -> `line-number-deco.disableRelativeLineNumbers`
- Fix typo Extension Config name
  - `enableRlativeLineOnDefault` -> `enableRelativeLine`
- Mention Emacs in `README.md`
  - this extension is useful for Emacs users too
- Add decoration for consecutive line numbers
- Add new options
  - `line-number-deco.enableRepeatingDigits`
  - `line-number-deco.disableRepeatingDigits`
  - `line-number-deco.enableRepeatingDigitsForUser`
  - `line-number-deco.disableRepeatingDigitsForUser`
  - `line-number-deco.updateColorAtRepeatingDigits`
  - `line-number-deco.updateColorAtRepeatingDigitsForUser`

## 0.0.7

- Add 'nvim' and 'helix' to `README.md`
- Decorate only the visible lines, to improve speed
- Delete Commands list and Configuration list from `README.md`

## 0.0.8

- Fix bug that decoration is not updated when the cursor is moved to the end of the line
- Fix bug that decoration is not updated when the document size is smaller than the editor size

## 0.0.9

- Declare `extensionKind` (`ui`, `workspace`) so the extension loads on either side of a remote session
- Published to the Marketplace on 2024-02-25; there was no GitHub release, which is why this entry was reconstructed later

## 0.0.10

- The scope radio also selects which scope the panel shows, so a user-level value is visible even when the workspace overrides it
- Color settings show a color picker in `settings.json` (#34)
- Fix relative numbers disappearing below a folded region (#32)
- Fix numbers not updating when mouse-scrolling an editor that does not have the cursor (#30)
- Decorate visible editors on startup and when editors become visible, instead of waiting for the first cursor move or scroll
- Sequential-digit line numbers (123, 543, 10) can get their own color — poker mode (#12)
- Releases are built by GitHub Actions on tag push: tests on three OSes, a packaged VSIX with build provenance, and an installation smoke test (#29)
- The VSIX no longer ships tests, the generator, or CI files
- CI clicks the settings panel for real before a release can regress it (ExTester on xvfb)
- Package manager is pnpm instead of Yarn
- A settings panel in the activity bar previews toggles and colors live, with per-row Apply and Apply all per workspace or user (#21)
- List settings and commands in `README.md` (#20), add an `init.lua` example (#31), and trim the recommended plugin list to maintained extensions (#26)
- Commands to show, hide and toggle the settings panel, callable from the palette or init.lua
- The panel also controls VS Code's editor.lineNumbers, staged like everything else (no live preview: VS Code draws its own numbers)
- Color rows expand into HSL or RGB slider editors, because the native picker's 2-D plane looks the same in every format
- Color rows gain a 2-D picking surface, an editable hex field and Reset controls beside Apply

## 0.0.11

- Same content as the 0.0.10 GitHub release. The version number moves because a different build was published to the Marketplace as 0.0.10 back in January 2025, and the store rejects a number it has seen; the release pipeline now refuses to ship a version the Marketplace already has
- The VSIX no longer carries the README images or the icon source; the packaged README already loads them from the repository (about 680 KB down to about 90 KB)

## 0.0.12

- Line numbers on lines an error or a warning starts on take the diagnostic's color, ahead of every other rule including the current line ([#74](https://github.com/ShortArrow/line_number_deco/issues/74))
- Line numbers whose distance from the cursor is a multiple of five (5, 10, 15) can get their own color, after sequential digits and ahead of the rainbow ([#75](https://github.com/ShortArrow/line_number_deco/issues/75))
- Dependency advisories cleared: serialize-javascript, fast-uri, qs, diff, js-yaml, undici, markdown-it and brace-expansion move past their patched versions (mocha goes 10 to 11 along the way); the two advisories without a fix, both in extract-zip inside the UI-test harness, are dismissed with their reasoning recorded on the alerts
- While a movement key is held, the numbers follow the cursor at up to one update per frame (16 ms) instead of one per 50 ms
- The settings panel remembers the selected scope across a switch to another sidebar view, and asks the extension for the current state as soon as it is shown again
- The extension stays enabled in Restricted Mode and in virtual workspaces, where VS Code used to switch it off because the manifest did not say it was safe there
- A Sponsor link to [github.com/sponsors/ShortArrow](https://github.com/sponsors/ShortArrow) appears on the Marketplace page and in the extension details header
- Command titles and setting descriptions are rewritten in consistent English (every id is unchanged); the README is reordered around the product, the contributor guide and decision records are brought up to date, and the missing 0.0.9 entry is restored to this file
- Repeating-digit, sequential-digit and multiples-of-five line numbers now take their color from the theme, so they stay readable on light themes; dark themes look the same, and a color you set yourself is kept
- The settings panel picks colors with VS Code's built-in color picker (2-D surface, hue strip, HEX/RGB/HSL) instead of its own sliders and surface, and the hex field also accepts an alpha channel (`#rrggbbaa`)
- Toggle rows in the settings panel gain the same Reset button as the color rows, discarding a switch flipped but not yet applied
- Each color row in the settings panel shows the saved color in a small swatch beside the picker, so a staged color can be compared with what it replaces; an empty setting shows its theme color
- A dimmed row in the settings panel explains itself on hover, naming the selected scope and where the value it shows comes from
- Staged colors and switches in the settings panel survive a scope flip, a theme change, or another row's Apply/Reset, and Apply after a scope flip writes the staged color instead of the saved one

## 0.0.13

- Apply all in the settings panel no longer discards a color, switch or line number mode staged while its saves are running, and a row staged again during its own Apply keeps the newer value
- A row being applied keeps showing the staged value until the save completes, instead of flashing back to the old one
- A save that fails (for example to Workspace settings with no folder open) leaves the value staged and shows an error naming the setting, instead of losing it silently; within Apply all, the other settings are still saved
- Apply on a row with nothing staged writes nothing
- A value just staged in the settings panel is no longer undone by a state update that crossed it on the way, and a line number mode chosen in the panel stays shown through a scope flip or another row's update
- A row's Apply, and Apply all, are disabled while their save is running, so a double click saves once
- What is being typed in a color row's hex field is no longer overwritten while the field has focus; a reset of the row still reaches it
- With no folder open, the settings panel opens on User and its Workspace radio is disabled with a hover saying why, instead of offering a scope that cannot be written; the radio follows a folder being opened or closed
- Switching the sidebar to another view no longer discards what is staged in the settings panel; the staged values keep previewing in the editor until applied or reset

## 0.0.14

- The settings panel's buttons, Reset icons and hex fields take the size, corner radius and focus ring of VS Code's own; Apply all is primary, and so is a row's Apply while that row has an unapplied change; Apply all and Reset all stay in view at the bottom of the panel while it scrolls
- In high contrast themes the settings panel outlines a switch that is on and the current line number mode, which were drawn in the same black as the panel
- Settings panel rows follow the sidebar width: a wide sidebar puts each row's controls beside its label, and a narrow one moves them under it without scrolling sideways
- Rainbow line numbers that would read below 4.5:1 against the theme background are darkened on light themes and lightened on dark ones, keeping their hue; `LineNumberDeco.rainbowMinimumContrast` sets the ratio to 3, 4.5 or 7, or turns it off so the highlight colors stand out more
- Dependency advisories cleared: markdown-it and follow-redirects, both inside the packaging and publishing tools, move past their patched versions

## 0.0.15

- The input box of each color command names what the command's title names: "the rainbow center", "the current line number" and "inactive line numbers" replace "center of rainbow", "active row number" and "inactive row number"
- Dependency advisories cleared: minimatch, inside the build and test tools, moves past its patched version
- `LineNumberDeco.pulseDiagnostics`, off by default, lets the line numbers of error and warning lines slowly brighten and dim once every 1.6 seconds; `workbench.reduceMotion` set to on stops it, and the settings panel has a switch for it
- VS Code 1.101 or later is required; earlier versions no longer receive updates of the extension
- With one file open in two editors side by side, typing in one also redraws the line numbers of the other, which used to keep its old numbers until its own cursor moved or it scrolled
- The activity-bar icon also carries the main icon's cursor circle and, above and below the "12", a small 1 and two dots, so the two icons read as one mark
- The extension's code in the VSIX is minified, from about 114 KB to 56 KB

## Unreleased

- The box of a "for user" color command shows the color saved in the user settings as its placeholder. When none is saved there, it shows the default (`#0000ff` for the rainbow center, no color for the others). When the workspace held a color of its own, the box used to show that color, though the command writes only to the user settings
- The `Update color of …` commands save only a color: text such as `banana` or `#12` is refused in the box with a message saying what is taken, where it used to be saved and announced as an updated color. Every css color is taken, such as a hex color, a color name, a system color, `var(--name)` or a color function with the arguments it takes (`rgb(banana)` is refused); for the rainbow center `#rrggbb` or `#rrggbbaa` only, and spaces typed around a color are dropped
- The marks above and below the "12" in the activity-bar icon are three dots that shrink away from it, in place of a small 1 and two dots
- Dependency advisories cleared: minimatch, cross-spawn and css-what, inside the build and test tools, and glob, tar and http-cache-semantics, inside the settings-panel test harness, move past their patched versions
- A `LineNumberDeco.centerColorOfRainbow` that is not `#rrggbb` or `#rrggbbaa`, such as `red`, `#fff` or an empty value, paints the rainbow of the default center `#0000ff`; every rainbow line used to be handed the color `#NaNNaNNaN`
- The description of `LineNumberDeco.centerColorOfRainbow` says the color is where the rainbow's hues are counted from and that the current line's own number keeps the current line color; it read as if the current line were painted in it
- The settings panel opens when `settings.json` holds a color that is not text, such as `"LineNumberDeco.foreground": 0`, and shows that row as if no color were saved there; building the panel used to fail
- A "for user" color command saves the color typed into the user settings also when the workspace already holds that color, and says the color is updated; it used to save nothing and say nothing, so the color did not reach other folders. Typing the color the user settings already hold, while the workspace overrides it, is no longer announced as an update
- A color row of the settings panel can be emptied: clearing its hex field and clicking the row's Apply saves the row empty: in the User scope the theme color is back (for the rainbow center, the default center), and in the Workspace scope the workspace's value is removed, so the row follows the user settings again, also when the workspace held an empty value written in `settings.json`; Apply on an emptied field used to save nothing, and a saved color could be removed only in `settings.json`. Apply all still leaves a row with an emptied field alone
- Text typed into a hex field of the settings panel right after moving the row's color picker stays as typed; it used to be replaced by the picked color as soon as any setting changed
- The editor and settings panel now skip any switch value other than true or false and use the next value in order, from Workspace to User to the default. When Workspace holds text and User holds true or false, the editor now draws the User value, and the Workspace row shows that value and names User as its source. When the selected scope holds text, a number, an object or an array, the row used to show that scope as its source. It is now dimmed like a row with nothing saved there, and its hover says the switch is not set in that scope and names User settings or the default as the source, even though settings.json holds an entry there. A flip now stays visible and marks the row as changed. The row's Apply and Apply all still write true or false into the selected scope. If the first saved value, reading Workspace then User, is of the wrong type and no scope below it holds true or false, the default now determines what the editor draws. In that case, nonempty text, including the text true, a nonzero number, or any object or array, even an empty one, used to turn a default-off feature on while the panel showed it off. The feature now goes off. Saving true without quotes or turning the feature on in the panel and applying it keeps it on. Under the same condition, relative numbers saved as the text false stay on and now show on in the panel, and relative numbers saved as 0, empty text or null come back on by default. To hide them again, save false without quotes, or turn relative numbers off in the panel and apply
