# G$tick Golf: beta round 12 report

**What it is:** shot callouts. After a shot the toast now says something about it, picked at random from a list for that kind of shot, and never the same line twice in a row. Nothing else changed: no course, swing, sound, physics or save-format changes.

## The lines and when they show

| Kind | When | Lines |
|---|---|---|
| Pure | the shot is PURE (the same rule as before) | Flushed it, You're an absolute stick piece, Pure, Slotted, Striped it, Piped, Nutted it, Laced it, Butter |
| Slice | the shot is a SLICE | Stay on the planet, Banana ball, Hello, parking lot, Out of the area code |
| Hook | the shot is a HOOK | Stay on the planet, You hooked it, Snap hook, Duck hook, Shut the face, Turned it over. A lot. |
| Chunked | a full swing with a slow enough tempo to cost real distance (tempo below 0.9), when it isn't pure, a slice or a hook | Chunked it, Laid the sod over it |
| Long drive | driver off the tee that finishes at least 1.15x its 100% carry (with the power upgrades): about 282 yd with no upgrades. A pure 100% drive on flat ground runs about 265, so it takes a bigger swing or help from wind or slope | Mashed, Sent it, That's a cart ride |
| Stuck it | a shot from 30 m (33 yd) or more that finishes on the green within 3 m (10 ft) of the pin | Dotted, Stuck it, Kick-in range |
| Thin | a swing of 60% or more that never gets 2.5 m off the ground yet goes 25 m or more | Skulled it, Worm burner |
| Putt way long | past the hole by 2.4 m (8 ft) or more, and by at least 35% of the putt's length | Hammer hands, Easy, big dog, Bring a lunch |
| Putt short | short by 0.9 m (3 ft) or more, and by at least 25% of the putt's length | Never up, never in, Hit it, Alice |
| Holed | a hole-out from off the green, or a putt from 1.8 m (6 ft) or more | Drained, Wet, Cash, Bottom of the cup |

- **Where they show:** pure, slice, hook and chunked replace the headline of the toast at contact ("FLUSHED IT · PURE", "SNAP HOOK · HOOK · OVERSWING"). Long drive, stuck it and thin replace the headline of the toast when the ball stops; the shot shape moves into the line under it with the carry and total. Putts show the callout as the headline with "22 ft long" under it. Holed puts the line in the score popup: "BIRDIE / DRAINED · +40 COINS".
- A pure drive can get two: "Flushed it" at contact and "Sent it" when it stops.
- **The game has no fat or thin strike** in its physics. Chunked uses the slow-tempo penalty, which is what makes a full swing come up short. Thin catches the low runners that do happen (a ball knocked down by a tree, a low punch), so it will be rare.
- Long lines get a slightly smaller size and wrap onto two lines: "YOU'RE AN ABSOLUTE STICK PIECE" fits a 360 px wide phone in two lines.

## Adding lines
- All the lines are in `CALLOUTS` in game.js, one list per kind. Add a line to a list and rebuild. The thresholds are `FEEL.callout`.
- Each shot records which kinds it got in `G.shot.calls` (for example `['pure', 'longDrive']`), so the crowd reactions in a later round can react to the same outcomes.

## Tests
- `test/callouts12.js` (new): staged shots on a tour hole through the real `takeShot` and the real toasts: pure "FLUSHED IT · PURE", hook "SHUT THE FACE · HOOK", slice "HELLO, PARKING LOT · SLICE", slow tempo "LAID THE SOD OVER IT · STRAIGHT · SLOW TEMPO", a 112% drive "SENT IT" (312 yd), a wedge from 55 m to the pin "KICK-IN RANGE", a putt 22 ft long "EASY, BIG DOG", 15 ft short "NEVER UP, NEVER IN", 4 ft long stays "4 ft long", a holed 3 m putt "CASH · +250 COINS". 3,000 random draws: no line twice in a row, all 38 lines used; one list drawn 500 times in a row still never repeats. The longest line fits at 360 and 393 px. No page errors.
- `test/savecompat11.js` against the round 11 site: round 11 saves (a round half played on Augusta and on a generated course) load with nothing changed.
- `test/app4.js` (install, offline, update) passes.
- Not re-run: course, swing, putting and sound tests (none of that changed). Frame time isn't affected: the callouts are the same toast card as before, with different words.
- Not staged in a test: the thin callout (hard to set up on purpose; the rule is three comparisons in `shotEnded`).

## Only the phone can tell
1. Do the lines read well at the speed they show (1.7 s at contact, 2.4 s at the end)?
2. Does "Mashed" / "Sent it" come up about as often as feels right? If it's too rare or too common, the number is `FEEL.callout.driveK`.
3. Does "Hammer hands" fire on the putts that deserve it, and not on a normal lag putt that runs a bit by?
