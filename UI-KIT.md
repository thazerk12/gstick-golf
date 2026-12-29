# The G$tick Golf UI kit (round 36)

One look for every menu, sheet and pop-up: **the clubhouse**. The kit is `ui-kit.css` (build.py puts it in the page right after the page's own styles, so it wins over older rules of the same weight). Screens rearranged by round 36 live in `game/26b-ui-kit.js`; the loading screen's quotes in `game/26a-loading-quotes.js`.

Taylor's direction (Dec 29): the menus looked "rough and dated", "designed on an Excel spreadsheet", and must not look AI-made either. So:

- **Materials, not boxes.** Felt (green, behind lists and sheets), paper (cream cards), brass (the one main button), wood (frames, bars), leather (sheet headers).
- **Ink outlines only on things you press** (buttons, switches, the back square). Never a box round each row of text: rows are split by a hairline.
- **One focal thing per screen** (one brass button, one big number, one picture).
- **No** glows, neon gradients, glass blur, stock icons or emoji.
- **Golfer-clear, never dumbed down:** keep the real choices, lay them out better.

## Tokens (CSS variables on :root)
| Kind | Names |
|---|---|
| Colour | `--k-ink` `--k-ink2` `--k-ink3` · `--k-paper` `--k-paper2` `--k-paper3` `--k-paper-hi` · `--k-felt` `--k-felt2` `--k-felt3` `--k-grass` `--k-on` · `--k-brass` `--k-brass-hi` `--k-brass-lo` · `--k-wood` `--k-wood2` `--k-wood3` `--k-leather` · `--k-red` `--k-cream-dim` |
| Type | `--k-f-title` (Fraunces italic 900: names of things, screen titles) · `--k-f-body` (**Barlow**, Taylor's pick Dec 29, self-hosted in `fonts/barlow-*.woff2`, 500-800; Archivo fallback). `--f-body` now points at Barlow too. Sizes `--k-t-hero` 34 · `--k-t-title` 26 · `--k-t-h` 19 · `--k-t-row` 16 · `--k-t-body` 14.5 · `--k-t-cap` 12.5 · `--k-t-over` 11.5 |
| Space | `--k-s1`..`--k-s6` = 4, 8, 12, 16, 24, 32 px |
| Shape | `--k-r-card` 18 · `--k-r-btn` 14 · `--k-r-ctl` 11 |
| Depth | `--k-lip` (5 px ink lip under pressables) · `--k-lip-sm` · `--k-drop` (soft shadow under cards) · `--k-ease` |

## Components (classes)
| Class | What |
|---|---|
| `.ck-felt` `.ck-paper` `.ck-wood` `.ck-leather` | surfaces |
| `.ck-title` `.ck-over` `.ck-cap` | a screen title (Fraunces), a small section label, a caption |
| `.ck-btn` / `.ck-btn.primary` / `.ck-btn.quiet` / `.danger` | paper button; brass main button (one per screen); quiet text button for leaving; red text |
| `.ck-sq` | the 44 px square button (back, close) |
| `.ck-sec` > `.ck-over` + `.ck-paper.ck-list` > `.ck-row` | a section of rows on felt. A row: `.ck-lbl` (label + `<small>` line), then a control |
| `.ck-sw` (+ `.on`) | switch |
| `.ck-seg` > `span` (+ `.on`) | every option in view, the chosen one raised. Use `.ck-row.stack` to put it under the label |
| `.ck-val` + `.ck-chev` | a value and a chevron (opens something) |
| `.ck-slider` (set `--v: 40%`) | slider (none in use yet) |
| `.ck-scrim` > `.ck-sheet.ck-felt` > `.ck-sheet-h.ck-leather` + `.ck-sheet-b` | a sheet that slides up (Settings) |

The rk- header bar (`.rk-bar`: back square, green sign, money pill) is the one header for menu screens; round 36 makes its sign shrink its letters to fit instead of cutting the name off.

## Who uses it
- **Round 36 (done):** Settings (one grouped sheet from the menu gear and from Pause), Pause, How to play, the loading screen, the clubhouse menu (live course in the window on Balanced/Sharp, the painting on Smooth), scorecard/results/range/notice/letter buttons, toasts.
- **To adopt:** My Bag and the Pro Shop (round 35), the tour home (round 34), the golfer customizer (round 37): use the tokens and classes; replace boxed rows with `.ck-list` rows; one `.ck-btn.primary` per screen.
