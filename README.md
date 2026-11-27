# hltb-plus
A userscripts for HowLongToBeat with some QoL improvements

## Installation
Go to the __Greasy Fork__ [link](https://greasyfork.org/es/scripts/583271-hltb) and click the __"Install this script"__ button.

## V0.9.12b - 2026-??-??
### Added
- New __RetroAchievements__ handle added to __Options__ page.
- New __User Stats__ section added to __Game edit__ page.
  - Adds __Game sessions__ tab.
  - Adds __Game progress__ tab.
    - Custom __Counters__.
    - Custom __Checklist__.
    - __RetroAchievements__ progress.

## V0.9.9 - 2026-10-28
### Added
- __Sessions summary__ section added to __Stats__ page.
  - Applies __Type__, __Year__, __Platform__ and __Storefront__ filters to the new __Sessions Summary__ section.
  - Adds __Sessions__, __Hours by Month__, __Hours by Week Day__ and __Hours by Platform__ summaries to __Sessions Summary__ section.
- New columns added to __Title List__.
  - Adds __Completion date__ column.
  - Adds __Sessions count__ column.

## V0.9.8 - 2026-10-21
### Added
- __Journal__ autoreloads after __Importing/Syncing__ data.

### Fixed
- Many features were broken after the last HLTB page update. Now everything works again.

## V0.9.7 - 2026-10-07
### Added
- A spinner is displayed while syncing the __Journal__.

### Updated
- Improves __lists__ changes rendering in the __Journal__ for mobile devices.
- __Most played games__ in the __Journal´s summary__ hides games with no play time.

### Fixed
- __Lists__ changes where not being detected for __custom tab 1_. Now is working properly.
- __Lists__ and __score__ are now properly imported into the __Journal__ from a __file__.

## V0.9.6 - 2026-10-01
### Added
- New __Journal__ link added to user profile options list.

### Updated
- __Journal__ is now rendered inside a modal dialog.

### Fixed
- "__Open Journal__" links on notifications now open the new Journal modal dialog.

## V0.9.5 - 2026-09-30
### Added
- Displays a __loading spinner__ while events are attached to __edit__ page until is ready.
- Speeds up plugin execution.

### Fixed
- Fix an issues with __sessions__ not being displayed in the correct order in the __Journal__.

## V0.9.4 - 2026-09-25
### Added
- When a Game changes __lists__, the change is stored and displayed in the corresponding __journal__ entry.
- When a Game's __score__ changes, the new score is stored and displayed in the corresponding __journal__ entry.

### Fixed
- Game's cover in the __Journal__ is now vertically centered inside it´s entry and the aspect ratio of the image is preserved.

## V0.9.3 - 2026-09-09
### Updated
- Notifications system improved.

## V0.9.2 - 2026-09-03
### Added
- New __Import__ journal functionality added to __Journal__ page.
- New __Sync__ journal functionality added to __Journal__ page.

### Fixed
- __File picker__ was not working on __Firefox__ browsers, now it is fixed.

## V0.9 - 2026-06-19
### Added
- New __Summary__ panel added to __Journal__ page with a __date range__ selector.
- Stats added to the __Summary__ panel (__*Games, Sessions and Time played*__).
- __Most played games__ section added to the __Summary__ panel.

## V0.8 - 2026-06-18
### Added
- __HLTB+__ section added to __Options__ page.
- A __Journal__ that tracks each of your game sessions, accessible through the *Journal* tab. Must be enabled in the __HLTB+__ section of the __Options__ page.

## V0.1 to V0.7 Features list:
- Keeps __Progess Timer__ visible on *mobile/small* devices.
- Adds a "Export" button to the user Games list to export the displayed list to a CSV file.
- Displays progress on the page title when a timer is running.
- Confirmation dialog to avoid losing progress on a running timer when __reloading__ or __closing__ the tab.
- Add __field__ selector for export functionality.
- Changes background color on when timer is __running *(green)*__ or __paused *(red)*__ to visually indicate status.
- After editing the progress on a game, a __notification__ is displayed with the duration of that session.
