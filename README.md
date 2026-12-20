# Warrior's Way Save Editor

**Last updated:** 12/20/2026.
A standalone, browser-local save editor for the Warrior's Way / StreetPass Battle game in Nintendo 3DS StreetPass Mii Plaza. No dependencies, servers, accounts or file uploads are needed.

## How to use
1. Export StreetPass Mii Plaza **ExtData** using JKSM on a homebrewed 3DS.
2. Back up the entire export and find `mgBtl0.dat` and `mgBtl1.dat`.
3. Download and open `index.html` in a modern browser, then open the two files.
4. Change the desired fields. Download the edited copies or choose **Overwrite** to write to the originally opened file or a different compatible save file.
5. Restore the edited ExtData using JKSM, and launch Warrior's Way. Keep your untouched backup!

Direct overwrite uses the browser's File System Access API (e.g. desktop Chrome/Edge). Other browsers can download edited copies. The editor explicitly asks for confirmation and checks the destination before writing. In the alternate destination mode, the entire edited save replaces the destination, not only individual fields.

## Supported fields
- Allied soldiers (normal maximum 9,999,999)
- Record army size (positive signed 32-bit maximum 2,147,483,647 on recognized EXTD saves)
- Castle rank (1–20) and countries conquered (0–20)
- Battle statistics, victories, visitors, and kingdom construction date

Record sizes above the game's normal limit may reset during play. Castle rank and country count edits were verified on a 3DS; story events, tickets, and all game versions are not guaranteed. The editor only touches known fields and uses structural checks for kingdom progress and wider record values.

## Development
Open `index.html` directly or serve it with any static HTTP server. Run `node test.mjs` for tests using synthetic saves and simulated writable file handles. No personal save files, Nintendo game assets, or credentials are included.

## References and license
Independently implemented with save-format research informed by:
- [ArmsAsuncion/StreetPassPuzzleEditor](https://github.com/ArmsAsuncion/StreetPassPuzzleEditor) (GPL-3.0)
- [GBAtemp community save-layout research](https://gbatemp.net/threads/mii-plaza-is-it-possible.420479/page-3)

Licensed under GPL-3.0-only; see [LICENSE](LICENSE). Independent fan utility, not affiliated with Nintendo.
