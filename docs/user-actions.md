# What a user can do, and what they expect to happen

Every action a user of the extension can take, against the states that change its outcome. Each row is one case, written as Given, When and Then. Then is what the user expects, taken from what they were told: the README, [settings.md](settings.md), [commands.md](commands.md), [panel-staging.md](panel-staging.md) and the descriptions in `package.json`. Where those are silent, Then is marked as an assumption.

The last four columns say what backs each row today.

- **Pinned by** names the test that fails if the behaviour changes, or says none. A name in backticks is a test file: `src/test` files are named without their `.test.ts`, and `ui-test` files, which drive a real VS Code, without their `src/` either. A text in double quotes after a name is part of the title of a test in that file.
- **Asserts** quotes, for each test named under Pinned by, the assertion in that test the row relies on. For a row that differs, it is the assertion of today's behaviour.
- **Today** says whether the extension does what Then says: same, differs, or not checked.
- **Evidence** says how Today was established: by a test, by running the functions named with the input named, or by reading the code only.
The `userActions` test holds the table to the code: every test file and title named under Pinned by exists and each title names one test, every assertion quoted under Asserts is still in the test it was quoted from, a row that differs names the test that shows it, a row whose evidence is a test names the test, every command and setting in `package.json` appears in a row (a command by its title, with the words … stands for named in the same row), and the summary below names exactly the rows that differ or are not checked. Each quoted assertion was chosen by reading its test against the row's Then; when the assertion is edited or leaves its test, the check fails and the row has to be read again.

## Rows where today's behaviour differs from Then

Against what a document tells the user:

| Row | What the user was told | What happens today |
| --- | --- | --- |
| C6 | A "for user" command writes to the user settings (commands.md) | Nothing is saved and nothing is said when the workspace already holds the color that was typed |
| K6 | An empty color uses the theme color, and every setting is editable from the panel (settings.md) | Emptying a color field and applying saves nothing; a saved color can be removed only in `settings.json` |
| K7 | A hex field the user is typing in is rewritten only when the value its row shows changes (panel-staging.md) | A state message rewrites the field with the picked color when the picker was moved just before |

Against an assumption of this table, where no document says what to expect:

| Row | Assumed expectation | What happens today |
| --- | --- | --- |
| C7 | The box of a "for user" command shows the user's saved color | It shows the color in force, which is the workspace's when the workspace holds one |
| C8 | Text that is not a color is refused | It is saved as typed and announced as an updated color |
| T4, L4 | A switch flipped back, or an option picked that is already saved, leaves the row unchanged | The row is marked as changed, and Apply writes the value into the selected scope |
| K5 | Apply all does not save a color row whose field shows text that is not a color | It saves the color staged before the field was edited |

With a value of the wrong type in `settings.json`, which VS Code hands through to the extension unchanged (the first three tests of `wrongTypedSettings`):

| Row | Assumed expectation | What happens today |
| --- | --- | --- |
| J4 | With `rainbowMinimumContrast` written as a number, the panel can still set it | A picked option loses its mark and the row's Apply does nothing; only Apply all saves it |
| J5 | A switch written as the text `"false"` is off | Any text counts as on, while the panel shows the switch off |
| J6 | With a color written as a number, the panel still opens | Building the panel fails |

Not checked at all: S3, S4, S5, E14 and E18, and what the user is told when a command cannot write (SW3, SW6, C10, C11).

## Starting and stopping

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | The extension was just installed and none of its settings is written anywhere | A file is opened | Relative numbers appear beside VS Code's own, in the theme's line number colors, and no decoration colors them | `userActionCases` "Must draw a file in the two theme colors of line numbers", `redraw` "Must draw an editor when it becomes visible beside another" | `assert.deepStrictEqual(colors, ['LineNumberDeco.activeForeground', 'LineNumberDeco.foreground', 'LineNumberDeco.foreground']);`, `assertDrawnFor(paint, editorOf(document));` | Same | Tests |
| S2 | Values are staged in the settings panel | The window is reloaded or VS Code quits | The staged values are gone and the saved settings are unchanged (README: nothing is saved until Apply) | None | None | Same | Code: the staged values live in memory only, `src/preview.ts` |
| S3 | The extension is drawing numbers | The extension is disabled or uninstalled | The numbers disappear and the settings stay in `settings.json` (assumption: VS Code's convention) | None | None | Not checked | None |
| S4 | A folder is opened in Restricted Mode | A file is opened | The numbers are drawn as in a trusted folder (`package.json` declares untrusted workspaces supported) | None | None | Not checked | None |
| S5 | A virtual workspace is open | A file is opened | The numbers are drawn (`package.json` declares virtual workspaces supported) | None | None | Not checked | None |

## In the editor

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| E1 | Relative numbers are on | The cursor moves to another line | Each line shows its distance to the cursor line, and the cursor line shows its own line number | `redraw` "when its cursor moves", `decorations` "Must label the distance to the active line" | `assert.strictEqual(paint.decorations.find((d) => d.range.start.line === 5)?.renderOptions?.before?.contentText, '6');`, `['2', '1', '11', '1', '2']` | Same | Tests |
| E2 | Two editors are visible | One is scrolled | The lines that came into view are numbered in that editor, and the other is left alone | `redraw` "when it scrolls", "Must redraw only the editor that scrolled" | `assert.ok(paint.decorations.some((d) => d.range.start.line === 400), 'line 400 was not drawn');`, `assert.ok(!redrawn.has(right.document), 'the editor beside it was redrawn');` | Same | Tests |
| E3 | A file has 9 lines | A tenth line is typed | The number column widens to two digits | `userActionCases` "Must widen the column from one digit to two when a tenth line is typed" | `assert.deepStrictEqual(widthsOf(ten), ['1.5em']);` | Same | Tests |
| E4 | Relative numbers are on | A key that edits or moves is held down | The numbers end as the last change left them | `redraw` "Must end a burst of edits", `userActionCases` "Must end a burst of cursor moves", `throttle` "Must coalesce a burst" | `assertDrawnFor(own[own.length - 1], editor);`, `['1', '21', '1']`, `assert.deepStrictEqual(calls, ['a', 'c']);` | Same | Tests |
| E5 | One file is shown in two split views | A line is added in one view | Both views are renumbered | `redraw` "Must redraw the other view of a split file" | `assertDrawnFor(paint, beside);` | Same | Tests |
| E6 | A file has a foldable block | The block is folded | Only the lines left in view are numbered, each by its distance in document lines | `redraw` "when a block folds", `visibleLines` "Must become ${name} to ${JSON.stringify(expected)}" | `assert.deepStrictEqual(folded, [], 'a line hidden in the fold was drawn');`, `assert.deepStrictEqual(visibleLineIndexes(input.ranges, input.lineCount), expected);` | Same | Tests |
| E7 | One editor is open | A second editor is opened beside it | The second editor is numbered | `redraw` "Must draw an editor when it becomes visible beside another" | `assertDrawnFor(paint, editorOf(document));` | Same | Tests |
| E8 | Several cursors are placed | Nothing else | Distances are counted from the primary cursor (assumption) | None | None | Same | Code: `readDecorationSettings` reads `editor.selection.active` |
| E9 | A file is empty or has one line | It is opened | Its only line shows 1 | None for this case | None | Same | Code: `buildLineDecorationSpecs` |
| E10 | The rainbow is on | The color theme is switched between dark and light | Every rainbow number stays readable on the new background | `redraw` "when the color theme changes", `ui-test/rainbowContrast` "Must keep every rainbow number readable" | `assert.ok(contrastRatio(color, background) >= 4.5,`, `left.map(({ label, color, background }) =>` | Same | Tests |
| E11 | Diagnostics coloring is on | A line gets an error or a warning | Its number takes the error or warning color, also on the cursor line; information and hints color nothing | `decorations` "Must color an error line over the active line itself", "Must color a warning line over its repeating digits", "Must keep errors and warnings only, letting an error win its line", `redraw` "when the diagnostics of its document change" | `'#ff0000'`, `assert.strictEqual(spec.color, '#123456');`, `marks([ [3, 'error'], [4, 'warning'], ])`, `assert.strictEqual(colorOf(2), 'editorError.foreground');` | Same | Tests |
| E12 | Diagnostics coloring and `pulseDiagnostics` are on | A line has an error | Its number brightens and dims once every 1.6 seconds, and is drawn solid once `workbench.reduceMotion` is `on` | `userActionCases` "Must take 1.6 seconds per breath", `pulse` "Must start each breath fully opaque and be dimmest halfway through it", `redraw` "Must stop the pulse when reduced motion is turned on" | `assert.strictEqual(PULSE_PERIOD_MS, 1600);`, `assert.ok(dimmest < 1, 'a breath that never dims is no pulse');`, `assert.strictEqual(opacityOf(paint, 2), undefined, 'the error line is still drawn dimmed');` | Same | Tests |
| E13 | `workbench.reduceMotion` is `auto` and the operating system asks for reduced motion | A line has an error with the pulse on | README promises a stop only for `on`; a user may expect `auto` to stop it too | `pulse` "Must pulse under the default reduced motion setting" | `assert.strictEqual(isPulseActive(true, 'auto'), true);` | Same as the README | Test; an extension cannot read the operating system's preference |
| E14 | An editor that is not a file is visible: the Output panel, a diff, a notebook cell | Nothing else | Not stated anywhere | None | None | Not checked | None |
| E15 | A redraw is waiting | Lines are deleted so that a line to be numbered no longer exists | No error reaches the user and the remaining lines are numbered (assumption) | None | None | Same | Code: `toDecorationOptions` skips the line and logs |
| E16 | Nothing happens in the editor | The user waits | Nothing is redrawn, apart from a running pulse | `userActionCases` "Must redraw nothing while nobody touches the editor" | `assert.deepStrictEqual(paints, []);` | Same | Tests |
| E17 | `editor.lineNumbers` is `relative`, `interval` or `off` | A file is opened | The extension's numbers are drawn all the same, beside whatever VS Code draws (README) | None | None | Same | Code: nothing reads `editor.lineNumbers` when drawing |
| E18 | Word wrap is on and a line wraps | Nothing else | One number per document line (assumption) | None | None | Not checked | None |

## Switch commands

The six pairs `Enable` and `Disable` of relative line numbers, rainbow, repeating digits, sequential digits, multiples of five and diagnostics, each for workspace and for user.

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SW1 | A folder is open | An `Enable … for workspace` or `Disable … for workspace` command runs, where … is `relative line numbers`, `rainbow`, `repeating digits color`, `sequential digits color`, `multiples of five color` or `diagnostics color` | The workspace settings hold the value, the user settings are untouched, and the editors follow | `workspace/workspaceSave` "${enable} and ${disable} must write ${setting} to the workspace" (all six pairs), `redraw` "when the extension's settings change" | `assert.deepStrictEqual(savedIn(nameOfExtension, setting), { workspace: true, user: undefined });`, `assert.deepStrictEqual(paint.decorations, []);` | Same | Tests |
| SW2 | Any window | An `Enable … for user` or `Disable … for user` command runs, where … is `relative line numbers`, `rainbow`, `repeating digits color`, `sequential digits color`, `multiples of five color` or `diagnostics color` | The user settings hold the value | `settingCommands` "to user settings by the time" (all six pairs) | `assert.strictEqual(userValueOf(setting), true,` | Same | Tests |
| SW3 | No folder is open | A `… for workspace` command runs | The user is told the workspace cannot be written, and the user settings are untouched (assumption; design-intent.md says it only of the panel) | None | None | Not checked | Code: the same write as C10, which a test shows failing with the user settings untouched |
| SW4 | A switch is already on | Its `Enable` command runs again | Nothing changes and no error appears (assumption) | None | None | Same | Code: `updateSetting` writes the same value |
| SW5 | The workspace holds off for a switch | Its `Enable … for user` command runs | The user settings hold on, and the editors stay off because the workspace value is in force (VS Code's rule) | None | None | Same | Code |
| SW6 | The settings file cannot be written: it is read-only, or it has a syntax error or unsaved edits | A switch command runs | The user is told the write failed (assumption: VS Code's convention) | None | None | Not checked | Code: `updateSetting` lets the failure reach VS Code |
| SW7 | A switch is staged in the panel | A command sets the same switch | The setting is saved; the editors and the row keep showing the staged value until it is applied or reset (panel-staging.md) | None | None | Same | Code: `stagedOrSaved` reads the staged value first |

`pulseDiagnostics`, `rainbowMinimumContrast` and `editor.lineNumbers` have no command, as the README says.

## Color commands

The eight `Update color of …` commands, each for workspace and for user.

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | A color is saved | An `Update color of … for workspace` or `Update color of … for user` command runs, where … is `the rainbow center`, `the current line number`, `inactive line numbers`, `repeating digits`, `sequential digits`, `multiples of five`, `error lines` or `warning lines` | A box names what the color paints and shows the saved color | `colorPrompt` "Must name what the color paints and show the saved color", `colorCommands` "must ask for the color of" | `assert.strictEqual(box.asked[0].placeHolder, '#aa0000');`, `assert.strictEqual(asked[0].prompt,` | Same | Tests |
| C2 | The box is open | `#00bb00` is typed and confirmed | The color is written to the command's scope and a message says so | `colorCommands` "${command} must write ${settingOf[base]} to user settings", `workspace/workspaceSave` "${command} must write ${setting} to the workspace", `colorPrompt` "Must announce a color once it is written" | `assert.strictEqual(userValueOf(settingOf[base]), '#00bb00');`, `assert.deepStrictEqual(savedIn(nameOfExtension, setting), { workspace: '#00bb00', user: undefined });`, `assert.deepStrictEqual(box.told, ['Color is updated by, #00bb00!']);` | Same | Tests |
| C3 | The box is open | It is dismissed | Nothing is written and nothing is said | `colorPrompt` "Must write nothing when the box is dismissed", `colorPromptAnswers` "Must say nothing when the box is dismissed" | `assert.strictEqual(userValueOf('errorForeground'), undefined);`, `assert.deepStrictEqual(told, []);` | Same | Tests |
| C4 | The box is open | It is confirmed empty | Nothing is written, so a color cannot be removed here | `colorPrompt` "Must write nothing when nothing is entered", `colorPromptAnswers` "Must keep a saved color when nothing is entered" | `assert.strictEqual(userValueOf('errorForeground'), undefined);`, `assert.strictEqual(userValueOf('errorForeground'), '#aa0000');` | Same | Tests |
| C5 | The scope holds `#aa0000` | The same color is typed | Nothing is said, and the scope holds the color as before | `colorPrompt` "Must neither write nor announce a color the scope already holds" | `assert.deepStrictEqual(box.told, []);` | Same | Test for the silence; code for the write, which `promptForColor` skips when the answer is the value in force |
| C6 | The workspace holds `#aa0000` and the user settings hold nothing | The "for user" command runs and `#aa0000` is typed | The user settings hold `#aa0000` and a message says so (commands.md: `ForUser` variants write to your user settings) | `workspace/colorPromptScopes` "Today the color the workspace holds, typed for the user" | `assert.strictEqual(userValue(), undefined);` | Differs: nothing is written and nothing is said | Test; `promptForColor` compares the answer with the value in force, not with the scope's own |
| C7 | The workspace holds `#aa0000` and the user settings hold `#00bb00` | The "for user" command runs | The box shows `#00bb00`, the color saved for the user (assumption) | `workspace/colorPromptScopes` "Today the box of a user color prompt shows the color of the workspace" | `assert.strictEqual(box.asked[0].placeHolder, '#aa0000');` | Differs: the box shows `#aa0000` | Test; `promptForColor` reads the value in force |
| C8 | The box is open | `banana`, `#12` or a color with spaces around it is typed | The text is refused, or the user is told it is not a color (assumption) | `colorPromptAnswers` "is saved as typed and announced as an updated color" | `assert.strictEqual(userValueOf('errorForeground'), answer);` | Differs: the text is saved as typed and announced as an updated color | Tests; `promptForColor` does not check the answer |
| C9 | The box is open | A css color name such as `red` is typed | It is saved; every color but the rainbow center accepts it (settings.md limits only the center to hex) | None | None | Same | Code |
| C10 | No folder is open | A "for workspace" color command runs and a color is typed | As SW3 | `colorCommands` "${command} must write ${settingOf[base]} to the workspace, not to user settings" | `assert.strictEqual(userValueOf(settingOf[base]), undefined);` | Same for the settings; what the user is told is not checked | Test |
| C11 | The settings file cannot be written | A color is typed | The failure is reported and no message says the color was updated | None | None | Not checked | Code: the message is sent only after the write has succeeded |
| C12 | A color is staged in the panel and none is saved | A color command for it runs | The box shows the default, not the staged color | `colorPrompt` "Must show the default when no color is saved, not one staged in the panel" | `assert.strictEqual(box.asked[0].placeHolder, '#0000ff');` | Same | Test |

## Panel commands and the activity bar icon

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | The panel is hidden | `Show settings panel` runs, or the activity bar icon is clicked | The panel opens with a row for every switch, select and color | `panelCommands` "Must show the settings panel", `panelView` "Must resolve the color panel with a picker per color when focused" | `'the settings panel is not visible after show'`, `'resolved panel html has no built-in line number control'` | Same | Tests for the command; every `ui-test` file opens the panel by the activity bar icon before its first test |
| P2 | The panel is showing | `Hide settings panel` runs | The sidebar closes | `panelCommands` "Must hide the settings panel" | `'the settings panel is still visible after hide'` | Same | Test for the panel no longer showing; code for the sidebar: `hideSettingsPanel` runs `workbench.action.closeSidebar` |
| P3 | Another view is showing in the sidebar | `Hide settings panel` runs | Nothing closes | None | None | Same | Code: `hideSettingsPanel` returns while the panel is not the view showing |
| P4 | The panel is hidden | `Toggle settings panel` runs twice | The panel opens, then closes | `panelCommands` "Must toggle the settings panel on and off" | `'the settings panel is still visible after the second toggle'` | Same | Test |
| P5 | Values are staged | The panel is hidden by the command or by switching to another sidebar view, then shown again | The staged values are still staged and were drawn in the editors meanwhile | `panelView` "Must keep a staged value when the view is hidden", `ui-test/panelApply` "U11" | `assert.strictEqual(getPendingPreview('foreground'), '#123456', 'hiding the view discarded the staged color');`, `"the color staged before the trip to Explorer was gone when the panel came back"` | Same | Tests for the staged values, hidden by switching views; code for the drawing: the editors read staged values whether or not the view shows. Hiding is not the closing the README speaks of, which is row AP10 |
| P6 | The panel is already hidden | `Hide settings panel` runs | It stays hidden | `panelCommands` "Must do nothing when hiding an already hidden settings panel" | `'the settings panel became visible after hiding it twice'` | Same | Test |

## Settings panel: the scope radio

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| N1 | A folder is open and the panel was never used | The panel opens | Workspace is selected | `panelHtml` "Must check an enabled Workspace radio when a folder is open", `panelState` "O2" | `the Workspace radio is not checked`, `assert.strictEqual(initialScope(undefined, true), 'workspace');` | Same | Tests |
| N2 | No folder is open | The panel opens | User is selected, and Workspace is disabled with a hover text that says why | `panelView` "Must open on User with the Workspace radio disabled", `panelHtml` "Must disable the Workspace radio and check User", `ui-test/panelApply` "U10" | `the User radio is not checked`, `'the disabled Workspace radio does not say why'`, `assert.strictEqual(markup.title, "Open a folder to edit Workspace settings");` | Same | Tests |
| N3 | The workspace and the user settings hold different values | User is clicked | The rows show the user values and nothing is written | `ui-test/panel` "U5", `panelState` "V2" | `"the row does not show the user scope's value after the radio was clicked"`, `{ value: '#u', source: 'user', pending: false }` | Same | Tests for what the rows show; code for the write: the radio's handler in `src/webview/panel.ts` posts no message |
| N4 | The selected scope holds nothing for a row | The panel shows the row | The row is dimmed, names where its value comes from, and explains it on hover | `panelHtml` "W2", "W2b", "W3", "W4", `panelState` "Must read ${JSON.stringify(title)} for ${source} under ${selected}" | `an inherited value is not marked inherited`, `title="Not set in Workspace settings; showing the value from User settings."`, `'the inherited row does not say where its value comes from'`, `'the toggle row does not name its source'`, `assert.strictEqual(inheritedTitle(selected, source), title);` | Same | Tests |
| N5 | User is selected | The user switches to another sidebar view and back | User is still selected | `ui-test/panel` "U6", `panelState` "O1" | `"the scope radio fell back to workspace after the view was hidden"`, `assert.strictEqual(initialScope('user', true), 'user');` | Same | Tests |
| N6 | The panel is showing | A folder is added to or removed from the window | Workspace becomes enabled or disabled, and a selection on Workspace moves to User | None | None | Same | Code: `showWorkspaceAvailable` in `src/webview/panel.ts` |
| N7 | A value was staged while Workspace was selected | User is clicked, then Apply | The value is written to the user settings (panel-staging.md: Apply writes where the radio points) | `workspace/workspaceSave` "to user settings when the scope is user, with a folder open", `panelMessages` "Must write the staged value, not the one an Apply message names" | `assert.deepStrictEqual(savedIn(section, name), { workspace: undefined, user: value });`, `assert.deepStrictEqual(saves, [{ key: 'foreground', value: '#123456', scope: 'user' }]);` | Same | Tests; the click sequence itself is not driven |

## Settings panel: switches

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | A switch is off: `enableRelativeLine`, `enableRainbow`, `enableRepeatingDigits`, `enableSequentialDigits`, `enableMultiplesOfFive`, `enableDiagnostics` or `pulseDiagnostics` | It is flipped | The editors follow at once, the row is marked as changed, and nothing is saved | `ui-test/panelToday` "U12", `preview` "Must become the previewed rainbow switch, then the configured value again" | `"a flip alone saved the switch"`, `assert.strictEqual(getEnableRainbow(), true);` | Same | Tests |
| T2 | A switch is staged | Its Apply is clicked | The value is saved to the selected scope and the mark clears | `ui-test/panelToday` "U12", `workspace/workspaceSave` "The panel must save ${key} to the workspace when the scope is workspace" | `"the row is still marked after its Apply was saved"`, `assert.deepStrictEqual(savedIn(section, name), { workspace: value, user: undefined });` | Same | Tests |
| T3 | A switch is staged | Its Reset is clicked | The switch returns to the saved state and nothing is saved | `panelMessages` "Must discard a staged switch on a reset of its row" | `assert.strictEqual(getPreviewToggle('enableRainbow'), undefined);` | Same | Test for the staged value and the save; code for the switch shown, which `renderState` draws from the saved value once nothing is staged |
| T4 | A switch is saved off | It is flipped on and then off again | The row is not marked as changed and Apply writes nothing (assumption) | `ui-test/panelToday` "U12" | `"the row is no longer marked after the switch came back"`, `await waitForSaved(key, false);` | Differs: the row stays marked, and Apply writes off into the selected scope | Test; `setPreviewToggle` stages whatever is sent |

## Settings panel: color rows

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K1 | A color row is showing: `centerColorOfRainbow`, `activeForeground`, `foreground`, `foregroundColorOfRepeatingDigits`, `foregroundColorOfSequentialDigits`, `foregroundColorOfMultiplesOfFive`, `errorForeground` or `warningForeground` | The native picker is dragged | The editors follow each frame, the hex field shows the picked color, and nothing is saved | `panelMessages` "Must become a pending preview without saving anything" | `assert.strictEqual(getPreviewColor('centerColorOfRainbow'), '#123456');` | Same | Test for the extension's half; code for the webview's |
| K2 | A color row is showing | `#rrggbb` or `#rrggbbaa` is typed into the hex field | The editors show the color and the picker follows, without its alpha | `hexColor` "Must accept ${value}", "Must show an alpha hex without its alpha" | `assert.strictEqual(isHexColor(value), true);`, `assert.strictEqual(pickerColor('#a1b2c3d4'), '#a1b2c3');` | Same | Tests for the rule; code for the handler |
| K3 | A color is staged | Text that is not a hex color is typed into the field: `#12`, `#fff`, `red` | The field is marked invalid, and the staged color stays | `hexColor` "Must reject" | `assert.strictEqual(isHexColor(value), false);` | Same | Tests for the rule; code for the handler |
| K4 | The field holds text that is not a hex color | The row's Apply is clicked | Nothing is saved and the field is marked invalid | `hexColor` "Must write nothing for ${JSON.stringify(value)}" | `assert.strictEqual(colorToApply(value), undefined);` | Same | Tests for the rule; code for the handler |
| K5 | A color was staged with the picker, and the field was then edited to text that is not a color | Apply all is clicked | The row is not saved, or the user is told (assumption) | `ui-test/panelToday` "U14" | `await waitForSaved(key, "#445566");` | Differs: the color staged before the edit is saved | Test; Apply all writes every staged key |
| K6 | A color is saved for a row | The field is emptied and Apply is clicked | The saved color is removed and the theme color is back (settings.md: empty uses the theme color, and every setting is editable from the panel) | `ui-test/panelToday` "U15", `hexColor` "Must write nothing for ${JSON.stringify(value)}" | `"emptying the field and applying changed the saved color"`, `assert.strictEqual(colorToApply(value), undefined);` | Differs: nothing is saved, and Reset only discards a staged value | Tests |
| K7 | The picker was just moved, and the user then types into the hex field | A state message arrives before the user finishes | The typed text stays (panel-staging.md: a focused field is rewritten only when the value its row shows changes) | `ui-test/panelToday` "U16", `panelState` "H2" | `"the typed text was not replaced by the picked color"`, `assert.strictEqual(hexFieldText(true, '#111111', '#111111'), undefined);` | Differs: the field is rewritten with the picked color | Test; `showInHexField` updates the field without recording what it shows |
| K8 | A color row is showing | A color is saved | The swatch beside the picker shows the saved color of the selected scope, and the theme color for an empty setting | `savedSwatch` "Must fill an empty setting with the theme color it falls back to", `panelHtml` "Must fill the saved-color swatch from the saved value or the theme color" | `savedSwatchFill('', '--vscode-LineNumberDeco-foreground'),`, `'the rainbow swatch does not show its saved color'` | Same | Tests for the fill; code for the scope: `renderState` hands `showSaved` the value of the selected scope |
| K9 | A row's setting is empty | Apply is clicked without touching the row | Nothing is written, and the theme color stays in force | `panelMessages` "Must write nothing for an Apply of a row that is not staged", `hexColor` "Must write nothing for ${JSON.stringify(value)}" | `assert.strictEqual(counts.postState, 2);`, `assert.strictEqual(colorToApply(value), undefined);` | Same | Tests |
| K10 | A setting holds a css name such as `red` | The panel opens | The field shows `red` and the picker shows black | `hexColor` "Must fall back to black for an empty value or a css name" | `assert.strictEqual(pickerColor('red'), '#000000');` | Same | Test for the picker; code for the field, which `renderState` fills with the saved text |

## Settings panel: selects

`Rainbow minimum contrast` and `Built-in line numbers`.

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | A select row is showing | An option is clicked | The option is marked and staged; the rainbow follows at once, and VS Code's own numbers change only on Apply | `ui-test/panel` "U1", "U2", "U4", `panelMessages` "Must stage a select without saving", "Must repaint a staged select whose setting the extension paints" | `"the clicked option lost data-current — the staged choice bounced back"`, `"the row does not show the staged-value marker after the click"`, `!(selectKey in saved),`, `assert.strictEqual(getPreviewColor('editor.lineNumbers'), 'relative');`, `assert.strictEqual(counts.refresh, 1);` | Same | Tests |
| L2 | An option is staged | Apply is clicked | It is saved to the selected scope; `Built-in line numbers` is written to `editor.lineNumbers` | `panelMessages` "Must save an applied select once", `workspace/workspaceSave` "The panel must save ${key} to the workspace when the scope is workspace" | `{ key: 'editor.lineNumbers', value: 'relative', scope: 'user' },`, `assert.deepStrictEqual(savedIn(section, name), { workspace: value, user: undefined });` | Same | Tests |
| L3 | An option is staged | Reset is clicked | The saved option is marked again | `ui-test/panel` "U3" | `"the reset did not restore the saved option and clear the staged marker"` | Same | Test |
| L4 | An option is saved | The same option is clicked | The row is not marked as changed (assumption) | `ui-test/panelToday` "U13" | `"the row is not marked after the click"`, `await waitForSaved("rainbowMinimumContrast", "4.5");` | Differs: the row is marked, and Apply writes the option into the selected scope | Test |

## Settings panel: Apply, Apply all, Reset all, and their orders

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AP1 | Several rows are staged | Apply all is clicked | Every staged row is saved to the selected scope | `panelMessages` "Must save every pending preview to the user scope on apply all", `panelStaging` "I1–I5" | `{ key: 'enableRainbow', value: true, scope: 'user' },`, `assert.strictEqual(report.failing, 0, formatReport(report));` | Same | Tests |
| AP2 | A row is not staged | Its Apply, or Apply all, is clicked | Nothing is written | `panelMessages` "Must write nothing for an Apply of a row that is not staged", `panelStaging` "I1–I5" | `assert.strictEqual(counts.postState, 2);`, `assert.strictEqual(report.failing, 0, formatReport(report));` | Same | Tests |
| AP3 | A row is staged | Its Apply is double-clicked | One save is made, and the button is disabled until it is answered | `ui-test/panelApply` "U9", `panelMessages` "Must write nothing for a row whose save is already in flight" | `"each entry is a click that reached Apply, and whether Apply was disabled once it was handled"`, `deps.saving.add('foreground');` | Same | Tests |
| AP4 | A save is in flight | Another value is staged for the same row | The newer value is not lost: it is saved by its own Apply or is still staged | `panelStaging` "Must keep a select staged again while its Apply is saving" | `assert.deepStrictEqual([...pendingNow()], [[selectKey, 'off']]);` | Same | Test |
| AP5 | Two rows are staged | Their Applies are clicked back to back | Both are saved, and neither row shows its old value in between | `ui-test/panelApply` "U8", `panelStaging` "Must show neither row at its old value" | `redrew a row at its old value`, `showed the color at its old value` | Same | Tests |
| AP6 | The settings file cannot be written | Apply is clicked | The row stays staged with its value, and an error names the setting | `panelStaging` "Must leave a color staged when its Apply fails", `panelMessages` "Must leave a row staged and name it in an error when its save fails" | `assert.ok(run.errors.some((message) => message.includes(colorKey)), 'no error named the key');`, `assert.ok(errors[0].includes('enableRainbow') && errors[0].includes('no folder'), errors[0]);` | Same | Tests with a save that is made to fail; a real read-only or broken settings file is not checked |
| AP7 | Several rows are staged | Reset all is clicked | Every staged value is dropped and nothing is saved | `panelMessages` "Must reset every pending preview without saving anything" | `assert.strictEqual(getPreviewColor('foreground'), undefined);` | Same | Test |
| AP8 | A save is in flight | The view is hidden and shown again | The save completes, and the row shows the saved value | None | None | Same | Code: the save does not depend on the view |
| AP9 | The panel is showing | A setting changes elsewhere: in `settings.json`, by a command, in another window, through Settings Sync | The rows show the new saved values, with staged values still over them | None for the listener | None | Same | Code: `registerColorPanel` posts the state on a configuration change |
| AP10 | Values are staged | The view is removed from the sidebar by unchecking it in the view's context menu | The staged values are dropped and the editors return to the saved values (README: discarded when the panel is closed) | None | None | Same | Code: `onDidDispose` in `src/panel.ts`; that this action is what disposes a view is from VS Code's API documentation, not seen in a window |

## Settings written by hand in settings.json

| Row | Given | When | Then | Pinned by | Asserts | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| J1 | The extension is running | A valid value is written and the file is saved | The editors follow without a reload | `redraw` "when the extension's settings change" | `assert.deepStrictEqual(paint.decorations, []);` | Same | Test |
| J2 | Nothing else | `centerColorOfRainbow` is set to something that is not `#rrggbb` or `#rrggbbaa` | The rainbow of the default center is drawn (settings.md) | `decorations` "Must paint the rainbow of the default center for ${JSON.stringify(center)}" | `colorsOf(lineIndexes, { ...rainbow, centerColorOfRainbow: '#0000ff' })` | Same | Tests |
| J3 | Nothing else | `rainbowMinimumContrast` is set to text the setting does not offer, such as `"5"` | 4.5 is used (assumption: the default) | `decorations` "Test the minimum contrast a rainbow option names" | `['sideways', 4.5],` | Same | Tests |
| J4 | Nothing else | `rainbowMinimumContrast` is set to the number `3` instead of the text `"3"` | The rainbow is held to 3, or to the default with the panel still able to set it (assumption) | `ui-test/panelToday` "U17", `wrongTypedSettings` "Today the minimum contrast written as the number 3 holds the rainbow to 4.5" | `"the picked option kept its mark"`, `await waitForSaved("rainbowMinimumContrast", "7");`, `assert.strictEqual(minimumContrastOf(getRainbowMinimumContrast()), 4.5);` | Differs: 4.5 is used; in the panel a picked option loses its mark at the next state message and the row's Apply does nothing, while Apply all saves it | Tests; `displayForScope` ignores a staged text over a saved number |
| J5 | Nothing else | A switch is set to the text `"false"` | The switch is off, or the value is ignored for the default (assumption) | `ui-test/panelToday` "U18", `wrongTypedSettings` "Today relative numbers switched off with the text" | `"the row is marked as staged"`, `'the text "false" turned the numbers off'` | Differs: any text counts as on, the panel shows the switch off, and a flip in the panel is not shown as staged | Tests |
| J6 | Nothing else | A color is set to a number such as `0` | The panel opens, and the row shows the value or nothing (assumption) | `wrongTypedSettings` "Today the settings panel cannot be built while a color is written as the number 0" | `assert.throws(() => renderPanelHtml(toggles, selects, rows, 'nonce', 'source', false), TypeError);` | Differs: building the panel fails | Test |
| J7 | Nothing else | A color is set to `null` | It is read as empty | None | None | Same | Run: `renderPanelHtml` renders the row with an empty field |
| J8 | `settings.json` holds a key the extension no longer reads | The extension starts | The key is ignored and nothing fails; CHANGELOG.md records no renamed or removed key | None | None | Same | Code: only known keys are read |

## States that do not apply

- **No network.** The extension makes no network request, so being offline changes nothing.
- **Two devices.** User settings reach another device through VS Code's Settings Sync and arrive as a changed setting (row AP9). Staged values never leave the window they were staged in.
- **Missing permission.** The only thing the extension writes is settings, covered by rows SW6, C11 and AP6.
- **An older configuration.** CHANGELOG.md records no renamed or removed key, so there is nothing to migrate (row J8).
- **A value in a folder of a multi-root workspace.** The settings are window settings, which VS Code does not read from a folder's own settings file.
