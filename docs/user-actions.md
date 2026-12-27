# What a user can do, and what they expect to happen

Every action a user of the extension can take, against the states that change its outcome. Each row is one case, written as Given, When and Then. Then is what the user expects, taken from what they were told: the README, [settings.md](settings.md), [commands.md](commands.md), [panel-staging.md](panel-staging.md) and the descriptions in `package.json`. Where those are silent, Then is marked as an assumption.

The last three columns say what backs each row today.

- **Pinned by** names the test that fails if the behaviour changes, or says none. A name in backticks is a test file: `src/test` files are named without their `.test.ts`, and `ui-test` files, which drive a real VS Code, without their `src/` either. A text in double quotes after a name is part of the title of a test in that file.
- **Today** says whether the extension does what Then says: same, differs, or not checked.
- **Evidence** says how Today was established: by a test, by running the functions named with the input named, or by reading the code only.
The `userActions` test holds the table to the code: every test file and title named under Pinned by exists, a row whose evidence is a test names the test, every command and setting in `package.json` appears in a row (a command by its title, with the words … stands for named in the same row), and the summary below names exactly the rows that differ or are not checked. It cannot tell whether the test a row names asserts what the row's Then says; only a reader of both can.

## Rows where today's behaviour differs from Then

Against what a document tells the user:

| Row | What the user was told | What happens today |
| --- | --- | --- |
| C6 | A "for user" command writes to the user settings (commands.md) | Nothing is saved and nothing is said when the workspace already holds the color that was typed |
| K6 | An empty color uses the theme color, and every setting is editable from the panel (settings.md) | Emptying a color field and applying saves nothing; a saved color can be removed only in `settings.json` |
| K7 | A hex field the user is typing in is rewritten only when the value its row shows changes (panel-staging.md) | A state message can overwrite the typing when the picker was moved just before; read from the code, not reproduced |

Against an assumption of this table, where no document says what to expect:

| Row | Assumed expectation | What happens today |
| --- | --- | --- |
| C7 | The box of a "for user" command shows the user's saved color | It shows the color in force, which is the workspace's when the workspace holds one |
| C8 | Text that is not a color is refused | It is saved as typed and announced as an updated color |
| T4, L4 | A switch flipped back, or an option picked that is already saved, leaves the row unchanged | The row is marked as changed, and Apply writes the value into the selected scope |
| K5 | Apply all does not save a color row whose field shows text that is not a color | It saves the color staged before the field was edited |

Resting on one premise that is not checked, that VS Code hands a value of the wrong type through to the extension:

| Row | Assumed expectation | What the extension's functions do with such a value |
| --- | --- | --- |
| J4 | With `rainbowMinimumContrast` written as a number, the panel can still set it | A picked option loses its mark and the row's Apply does nothing; only Apply all saves it |
| J5 | A switch written as the text `"false"` is off | Any text counts as on, while the panel shows the switch off |
| J6 | With a color written as a number, the panel still opens | Building the panel fails |

Not checked at all: S3, S4, S5, E14 and E18, and what the user is told when a command cannot write (SW3, SW6, C10, C11).

## Starting and stopping

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | The extension was just installed and none of its settings is written anywhere | A file is opened | Relative numbers appear beside VS Code's own, in the theme's line number colors, and no decoration colors them | `manifest` "must fall back to the manifest default", `suite/themeColors` "resolves to the theme color", `redraw` "Must draw an editor when it becomes visible beside another" | Same | Tests |
| S2 | Values are staged in the settings panel | The window is reloaded or VS Code quits | The staged values are gone and the saved settings are unchanged (README: nothing is saved until Apply) | None | Same | Code: the staged values live in memory only, `src/preview.ts` |
| S3 | The extension is drawing numbers | The extension is disabled or uninstalled | The numbers disappear and the settings stay in `settings.json` (assumption: VS Code's convention) | None | Not checked | None |
| S4 | A folder is opened in Restricted Mode | A file is opened | The numbers are drawn as in a trusted folder (`package.json` declares untrusted workspaces supported) | None | Not checked | None |
| S5 | A virtual workspace is open | A file is opened | The numbers are drawn (`package.json` declares virtual workspaces supported) | None | Not checked | None |

## In the editor

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| E1 | Relative numbers are on | The cursor moves to another line | Each line shows its distance to the cursor line, and the cursor line shows its own line number | `redraw` "when its cursor moves", `decorations` "Must label the distance to the active line" | Same | Tests |
| E2 | Two editors are visible | One is scrolled, with the mouse, without being the active one | The lines that came into view are numbered in that editor, and the other is left alone | `redraw` "when it scrolls", "Must redraw only the editor that scrolled" | Same | Tests |
| E3 | A file has 9 lines | A tenth line is typed | The number column widens to two digits | `redraw` "widening the column when the line count gains a digit" | Same | Tests |
| E4 | Relative numbers are on | A key that edits or moves is held down | The numbers end as the last change left them | `redraw` "Must end a burst of edits", `throttle` "Must coalesce a burst" | Same for edits | Tests; a held cursor key is not pinned by its own test |
| E5 | One file is shown in two split views | A line is added in one view | Both views are renumbered | `redraw` "Must redraw the other view of a split file" | Same | Tests |
| E6 | A file has a foldable block | The block is folded | Only the lines left in view are numbered, each by its distance in document lines | `redraw` "when a block folds", `visibleLines` | Same | Tests |
| E7 | One editor is open | A second editor is opened beside it | The second editor is numbered | `redraw` "when it becomes visible beside another" | Same | Tests |
| E8 | Several cursors are placed | Nothing else | Distances are counted from the primary cursor (assumption) | None | Same | Code: `readDecorationSettings` reads `editor.selection.active` |
| E9 | A file is empty or has one line | It is opened | Its only line shows 1 | None for this case | Same | Code: `buildLineDecorationSpecs` |
| E10 | The rainbow is on | The color theme is switched between dark and light | Every rainbow number stays readable on the new background | `redraw` "when the color theme changes", `ui-test/rainbowContrast` "Must keep every rainbow number readable" | Same | Tests |
| E11 | Diagnostics coloring is on | A line gets an error or a warning | Its number takes the error or warning color, also on the cursor line; information and hints color nothing | `decorations` "Test diagnostic colors on line numbers", `redraw` "when the diagnostics of its document change" | Same | Tests |
| E12 | Diagnostics coloring and `pulseDiagnostics` are on | A line has an error | Its number brightens and dims once every 1.6 seconds, and is drawn solid once `workbench.reduceMotion` is `on` | `pulse` "Must take between one and two seconds per breath", `redraw` "Must stop the pulse when reduced motion is turned on" | Same | Tests |
| E13 | `workbench.reduceMotion` is `auto` and the operating system asks for reduced motion | A line has an error with the pulse on | README promises a stop only for `on`; a user may expect `auto` to stop it too | `pulse` "Must pulse under the default reduced motion setting" | Same as the README | Test; an extension cannot read the operating system's preference |
| E14 | An editor that is not a file is visible: the Output panel, a diff, a notebook cell | Nothing else | Not stated anywhere | None | Not checked | None |
| E15 | A redraw is waiting | Lines are deleted so that a line to be numbered no longer exists | No error reaches the user and the remaining lines are numbered (assumption) | None | Same | Code: `toDecorationOptions` skips the line and logs |
| E16 | Nothing happens in the editor | The user waits | Nothing is redrawn, apart from a running pulse | `redraw` "Test the redraws no event may start" | Same | Tests |
| E17 | `editor.lineNumbers` is `relative`, `interval` or `off` | A file is opened | The extension's numbers are drawn all the same, beside whatever VS Code draws (README) | None | Same | Code: nothing reads `editor.lineNumbers` when drawing |
| E18 | Word wrap is on and a line wraps | Nothing else | One number per document line (assumption) | None | Not checked | None |

## Switch commands

The six pairs `Enable` and `Disable` of relative line numbers, rainbow, repeating digits, sequential digits, multiples of five and diagnostics, each for workspace and for user.

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| SW1 | A folder is open | An `Enable … for workspace` or `Disable … for workspace` command runs, where … is `relative line numbers`, `rainbow`, `repeating digits color`, `sequential digits color`, `multiples of five color` or `diagnostics color` | The workspace settings hold the value, the user settings are untouched, and the editors follow | `workspace/workspaceSave` "to the workspace, not to user settings" (all six pairs) | Same | Tests |
| SW2 | Any window | An `Enable … for user` or `Disable … for user` command runs, where … is `relative line numbers`, `rainbow`, `repeating digits color`, `sequential digits color`, `multiples of five color` or `diagnostics color` | The user settings hold the value | `settingCommands` "to user settings by the time" (all six pairs) | Same | Tests |
| SW3 | No folder is open | A `… for workspace` command runs | The user is told the workspace cannot be written, and the user settings are untouched (assumption; design-intent.md says it only of the panel) | None | Not checked | Code: the same write as C10, which a test shows failing with the user settings untouched |
| SW4 | A switch is already on | Its `Enable` command runs again | Nothing changes and no error appears (assumption) | None | Same | Code: `updateSetting` writes the same value |
| SW5 | The workspace holds off for a switch | Its `Enable … for user` command runs | The user settings hold on, and the editors stay off because the workspace value is in force (VS Code's rule) | None | Same | Code |
| SW6 | The settings file cannot be written: it is read-only, or it has a syntax error or unsaved edits | A switch command runs | The user is told the write failed (assumption: VS Code's convention) | None | Not checked | Code: `updateSetting` lets the failure reach VS Code |
| SW7 | A switch is staged in the panel | A command sets the same switch | The setting is saved; the editors and the row keep showing the staged value until it is applied or reset (panel-staging.md) | None | Same | Code: `stagedOrSaved` reads the staged value first |

`pulseDiagnostics`, `rainbowMinimumContrast` and `editor.lineNumbers` have no command, as the README says.

## Color commands

The eight `Update color of …` commands, each for workspace and for user.

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| C1 | A color is saved | An `Update color of … for workspace` or `Update color of … for user` command runs, where … is `the rainbow center`, `the current line number`, `inactive line numbers`, `repeating digits`, `sequential digits`, `multiples of five`, `error lines` or `warning lines` | A box names what the color paints and shows the saved color | `colorPrompt` "Must name what the color paints and show the saved color", `colorCommands` "must ask for the color of" | Same | Tests |
| C2 | The box is open | `#00bb00` is typed and confirmed | The color is written to the command's scope and a message says so | `colorCommands` "to user settings", `workspace/workspaceSave` "to the workspace, not to user settings", `colorPrompt` "Must announce a color once it is written" | Same | Tests |
| C3 | The box is open | It is dismissed | Nothing is written and nothing is said | `colorPrompt` "Must write nothing when the box is dismissed" | Same | Test |
| C4 | The box is open | It is confirmed empty | Nothing is written, so a color cannot be removed here | `colorPrompt` "Must write nothing when nothing is entered" | Same | Test |
| C5 | The scope holds `#aa0000` | The same color is typed | Nothing is written and nothing is said | `colorPrompt` "Must neither write nor announce a color the scope already holds" | Same | Test |
| C6 | The workspace holds `#aa0000` and the user settings hold nothing | The "for user" command runs and `#aa0000` is typed | The user settings hold `#aa0000` and a message says so (commands.md: `ForUser` variants write to your user settings) | None | Differs: nothing is written and nothing is said | Code: `promptForColor` compares the answer with the value in force, not with the scope's own |
| C7 | The workspace holds `#aa0000` and the user settings hold `#00bb00` | The "for user" command runs | The box shows `#00bb00`, the color saved for the user (assumption) | None | Differs: the box shows `#aa0000` | Code: `promptForColor` reads the value in force |
| C8 | The box is open | `banana`, `#12` or a color with spaces around it is typed | The text is refused, or the user is told it is not a color (assumption) | None | Differs: the text is saved as typed and announced as an updated color | Code: `promptForColor` does not check the answer |
| C9 | The box is open | A css color name such as `red` is typed | It is saved; every color but the rainbow center accepts it (settings.md limits only the center to hex) | None | Same | Code |
| C10 | No folder is open | A "for workspace" color command runs and a color is typed | As SW3 | `colorCommands` "to the workspace, not to user settings" (the command fails and the user settings are untouched) | Same for the settings; what the user is told is not checked | Test |
| C11 | The settings file cannot be written | A color is typed | The failure is reported and no message says the color was updated | None | Not checked | Code: the message is sent only after the write has succeeded |
| C12 | A color is staged in the panel and none is saved | A color command for it runs | The box shows the default, not the staged color | `colorPrompt` "Must show the default when no color is saved, not one staged in the panel" | Same | Test |

## Panel commands and the activity bar icon

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | The panel is hidden | `Show settings panel` runs, or the activity bar icon is clicked | The panel opens with a row for every switch, select and color | `panelCommands` "Must show the settings panel", `panelView` "Must offer every color row and switch the panel claims to carry" | Same | Tests |
| P2 | The panel is showing | `Hide settings panel` runs | The sidebar closes | `panelCommands` "Must hide the settings panel" | Same | Test |
| P3 | Another view is showing in the sidebar | `Hide settings panel` runs | Nothing closes | `panelCommands` "Must do nothing when hiding an already hidden settings panel" | Same | Test |
| P4 | The panel is hidden | `Toggle settings panel` runs twice | The panel opens, then closes | `panelCommands` "Must toggle the settings panel on and off" | Same | Test |
| P5 | Values are staged | The panel is hidden by the command or by switching to another sidebar view, then shown again | The staged values are still staged and were drawn in the editors meanwhile | `panelView` "Must keep a staged value when the view is hidden", `ui-test/panelApply` "U11" | Same | Tests; hiding is not the closing the README speaks of, which is row AP10 |

## Settings panel: the scope radio

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| N1 | A folder is open and the panel was never used | The panel opens | Workspace is selected | `panelHtml` "Must check an enabled Workspace radio when a folder is open", `panelState` "O2" | Same | Tests |
| N2 | No folder is open | The panel opens | User is selected, and Workspace is disabled with a hover text that says why | `panelView` "Must open on User with the Workspace radio disabled", `panelHtml` "Must disable the Workspace radio and check User", `ui-test/panelApply` "U10" | Same | Tests |
| N3 | The workspace and the user settings hold different values | User is clicked | The rows show the user values and nothing is written | `ui-test/panel` "U5", `panelState` "V2" | Same | Tests |
| N4 | The selected scope holds nothing for a row | The panel shows the row | The row is dimmed, names where its value comes from, and explains it on hover | `panelHtml` "W2", "W3", "W4", `panelState` "Test the hover text of a dimmed row" | Same | Tests |
| N5 | User is selected | The user switches to another sidebar view and back | User is still selected | `ui-test/panel` "U6", `panelState` "O1" | Same | Tests |
| N6 | The panel is showing | A folder is added to or removed from the window | Workspace becomes enabled or disabled, and a selection on Workspace moves to User | None | Same | Code: `showWorkspaceAvailable` in `src/webview/panel.ts` |
| N7 | A value was staged while Workspace was selected | User is clicked, then Apply | The value is written to the user settings (panel-staging.md: Apply writes where the radio points) | `workspace/workspaceSave` "to user settings when the scope is user, with a folder open", `panelMessages` | Same | Tests; the click sequence itself is not driven |

## Settings panel: switches

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | A switch is off: `enableRelativeLine`, `enableRainbow`, `enableRepeatingDigits`, `enableSequentialDigits`, `enableMultiplesOfFive`, `enableDiagnostics` or `pulseDiagnostics` | It is flipped | The editors follow at once, the row is marked as changed, and nothing is saved | `panelMessages`, `preview` | Same | Tests |
| T2 | A switch is staged | Its Apply is clicked | The value is saved to the selected scope and the mark clears | `panelMessages`, `workspace/workspaceSave` | Same | Tests |
| T3 | A switch is staged | Its Reset is clicked | The switch returns to the saved state and nothing is saved | `panelMessages` "Must discard a staged switch on a reset of its row" | Same | Test |
| T4 | A switch is saved off | It is flipped on and then off again | The row is not marked as changed and Apply writes nothing (assumption) | None | Differs: the row stays marked, and Apply writes off into the selected scope | Code: `setPreviewToggle` stages whatever is sent |

## Settings panel: color rows

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| K1 | A color row is showing: `centerColorOfRainbow`, `activeForeground`, `foreground`, `foregroundColorOfRepeatingDigits`, `foregroundColorOfSequentialDigits`, `foregroundColorOfMultiplesOfFive`, `errorForeground` or `warningForeground` | The native picker is dragged | The editors follow each frame, the hex field shows the picked color, and nothing is saved | `panelMessages` "Must become a pending preview without saving anything" | Same | Test for the extension's half; code for the webview's |
| K2 | A color row is showing | `#rrggbb` or `#rrggbbaa` is typed into the hex field | The editors show the color and the picker follows, without its alpha | `hexColor` | Same | Tests for the rule; code for the handler |
| K3 | A color is staged | Text that is not a hex color is typed into the field: `#12`, `#fff`, `red` | The field is marked invalid, and the staged color stays | `hexColor` "Must reject" | Same | Tests for the rule; code for the handler |
| K4 | The field holds text that is not a hex color | The row's Apply is clicked | Nothing is saved and the field is marked invalid | `hexColor` "Must write nothing for" | Same | Tests for the rule; code for the handler |
| K5 | A color was staged with the picker, and the field was then edited to text that is not a color | Apply all is clicked | The row is not saved, or the user is told (assumption) | None | Differs: the color staged before the edit is saved | Code: Apply all writes every staged key |
| K6 | A color is saved for a row | The field is emptied and Apply is clicked | The saved color is removed and the theme color is back (settings.md: empty uses the theme color, and every setting is editable from the panel) | `hexColor` "Must write nothing for" pins today's behaviour: an empty field writes nothing | Differs: nothing is saved, and Reset only discards a staged value | Test |
| K7 | The picker was just moved, and the user then types into the hex field | A state message arrives before the user finishes | The typed text stays (panel-staging.md: a focused field is rewritten only when the value its row shows changes) | `panelState` "H1", "H2", "H3" pin the rule, not this order | Differs: the field can be rewritten with the picked color | Code: `showInHexField` updates the field without recording what it shows; not reproduced |
| K8 | A color row is showing | A color is saved | The swatch beside the picker shows the saved color of the selected scope, and the theme color for an empty setting | `savedSwatch`, `panelHtml` "Must fill the saved-color swatch from the saved value or the theme color" | Same | Tests |
| K9 | A row's setting is empty | Apply is clicked without touching the row | Nothing is written, and the theme color stays in force | `panelMessages` "Must write nothing for an Apply of a row that is not staged", `hexColor` | Same | Tests |
| K10 | A setting holds a css name such as `red` | The panel opens | The field shows `red` and the picker shows black | `hexColor` "Must fall back to black for an empty value or a css name" | Same | Test |

## Settings panel: selects

`Rainbow minimum contrast` and `Built-in line numbers`.

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| L1 | A select row is showing | An option is clicked | The option is marked and staged; the rainbow follows at once, and VS Code's own numbers change only on Apply | `ui-test/panel` "U1", "U2", "U4", `panelMessages` "Must stage a select without saving" | Same | Tests |
| L2 | An option is staged | Apply is clicked | It is saved to the selected scope; `Built-in line numbers` is written to `editor.lineNumbers` | `panelMessages` "Must save an applied select once", `workspace/workspaceSave` | Same | Tests |
| L3 | An option is staged | Reset is clicked | The saved option is marked again | `ui-test/panel` "U3" | Same | Test |
| L4 | An option is saved | The same option is clicked | The row is not marked as changed (assumption) | None | Differs, as T4 | Code |

## Settings panel: Apply, Apply all, Reset all, and their orders

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| AP1 | Several rows are staged | Apply all is clicked | Every staged row is saved to the selected scope | `panelMessages` "on apply all", `panelStaging` "I1–I5" | Same | Tests |
| AP2 | A row is not staged | Its Apply, or Apply all, is clicked | Nothing is written | `panelMessages` "Must write nothing for an Apply of a row that is not staged", `panelStaging` "I1–I5" | Same | Tests |
| AP3 | A row is staged | Its Apply is double-clicked | One save is made, and the button is disabled until it is answered | `ui-test/panelApply` "U9", `panelMessages` "Must write nothing for a row whose save is already in flight" | Same | Tests |
| AP4 | A save is in flight | Another value is staged for the same row | The newer value is not lost: it is saved by its own Apply or is still staged | `panelStaging` "Must keep a select staged again while its Apply is saving", `ui-test/panelApply` "U7" | Same | Tests |
| AP5 | Two rows are staged | Their Applies are clicked back to back | Both are saved, and neither row shows its old value in between | `ui-test/panelApply` "U8", `panelStaging` "Must show neither row at its old value" | Same | Tests |
| AP6 | The settings file cannot be written | Apply is clicked | The row stays staged with its value, and an error names the setting | `panelStaging` "Must leave a color staged when its Apply fails", `panelMessages` "Must leave a row staged and name it in an error when its save fails" | Same | Tests with a save that is made to fail; a real read-only or broken settings file is not checked |
| AP7 | Several rows are staged | Reset all is clicked | Every staged value is dropped and nothing is saved | `panelMessages` "Must reset every pending preview without saving anything" | Same | Test |
| AP8 | A save is in flight | The view is hidden and shown again | The save completes, and the row shows the saved value | None | Same | Code: the save does not depend on the view |
| AP9 | The panel is showing | A setting changes elsewhere: in `settings.json`, by a command, in another window, through Settings Sync | The rows show the new saved values, with staged values still over them | None for the listener | Same | Code: `registerColorPanel` posts the state on a configuration change |
| AP10 | Values are staged | The view is removed from the sidebar by unchecking it in the view's context menu | The staged values are dropped and the editors return to the saved values (README: discarded when the panel is closed) | None | Same | Code: `onDidDispose` in `src/panel.ts`; that this action is what disposes a view is from VS Code's API documentation, not seen in a window |

## Settings written by hand in settings.json

| Row | Given | When | Then | Pinned by | Today | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| J1 | The extension is running | A valid value is written and the file is saved | The editors follow without a reload | `redraw` "when the extension's settings change" | Same | Test |
| J2 | Nothing else | `centerColorOfRainbow` is set to something that is not `#rrggbb` or `#rrggbbaa` | The rainbow of the default center is drawn (settings.md) | `decorations` "Test a rainbow center that does not read as a color" | Same | Tests |
| J3 | Nothing else | `rainbowMinimumContrast` is set to text the setting does not offer, such as `"5"` | 4.5 is used (assumption: the default) | `decorations` "Test the minimum contrast a rainbow option names" | Same | Tests |
| J4 | Nothing else | `rainbowMinimumContrast` is set to the number `3` instead of the text `"3"` | The rainbow is held to 3, or to the default with the panel still able to set it (assumption) | None | Differs: 4.5 is used; in the panel a picked option loses its mark at the next state message and the row's Apply does nothing, while Apply all saves it | Run: `minimumContrastOf(3)` returns 4.5, and `displayForScope` ignores a staged text over a saved number. Not checked: that VS Code hands the number through, and the click path |
| J5 | Nothing else | A switch is set to the text `"false"` | The switch is off, or the value is ignored for the default (assumption) | None | Differs: any text counts as on, the panel shows the switch off, and a flip in the panel is not shown as staged | Run: `buildLineDecorationSpecs` with `enableRelativeLine: "false"` draws numbers. Not checked: that VS Code hands the text through |
| J6 | Nothing else | A color is set to a number such as `0` | The panel opens, and the row shows the value or nothing (assumption) | None | Differs: building the panel fails | Run: `renderPanelHtml` with a workspace value of `0` throws "value.replace is not a function". Not checked: that VS Code hands the number through |
| J7 | Nothing else | A color is set to `null` | It is read as empty | None | Same | Run: `renderPanelHtml` renders the row with an empty field |
| J8 | `settings.json` holds a key the extension no longer reads | The extension starts | The key is ignored and nothing fails; CHANGELOG.md records no renamed or removed key | None | Same | Code: only known keys are read |

## States that do not apply

- **No network.** The extension makes no network request, so being offline changes nothing.
- **Two devices.** User settings reach another device through VS Code's Settings Sync and arrive as a changed setting (row AP9). Staged values never leave the window they were staged in.
- **Missing permission.** The only thing the extension writes is settings, covered by rows SW6, C11 and AP6.
- **An older configuration.** CHANGELOG.md records no renamed or removed key, so there is nothing to migrate (row J8).
- **A value in a folder of a multi-root workspace.** The settings are window settings, which VS Code does not read from a folder's own settings file.
