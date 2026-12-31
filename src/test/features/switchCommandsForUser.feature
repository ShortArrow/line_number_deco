Feature: Switch commands and user settings when no folder is open

Scenario: SW2 Enable rainbow for the user
  Given no folder is open
  And the user settings hold false for "LineNumberDeco.enableRainbow"
  When I run "LineNumberDeco: Enable rainbow for user"
  Then the user settings hold true for "LineNumberDeco.enableRainbow"

Scenario: SW2 Disable rainbow for the user
  Given no folder is open
  And the user settings hold true for "LineNumberDeco.enableRainbow"
  When I run "LineNumberDeco: Disable rainbow for user"
  Then the user settings hold false for "LineNumberDeco.enableRainbow"

Scenario: SW4 Enable rainbow again when it is already on
  Given no folder is open
  And the user settings hold true for "LineNumberDeco.enableRainbow"
  When I run "LineNumberDeco: Enable rainbow for user"
  Then the command finishes without error
  And the user settings hold true for "LineNumberDeco.enableRainbow"

Scenario: SW3 Refuse to enable rainbow for the workspace when no folder is open
  Given no folder is open
  And the user settings hold nothing for "LineNumberDeco.enableRainbow"
  When I run "LineNumberDeco: Enable rainbow for workspace"
  Then the command is refused
  And the refusal says the workspace settings cannot be written because no folder is open
  And the user settings hold nothing for "LineNumberDeco.enableRainbow"
