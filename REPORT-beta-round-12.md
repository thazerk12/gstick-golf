# G$tick Golf: beta round 12 report

**What it is:** shot callouts. After a shot the toast now says something about it, picked at random from a list for that kind of shot, and never the same line twice in a row. Nothing else changed: no course, swing, sound, physics or save-format changes.

## The lines and when they show

| Kind | When | Lines |
|---|---|---|
| Pure | the shot is PURE (the same rule as before) | Flushed it, You're an absolute stick piece, Pure, Slotted, Striped it, Piped, Nutted it, Laced it, Butter |
| Slice | the shot is a SLICE | Stay on the planet, Banana ball, Hello, parking lot, Out of the area code |
| Hook | the shot is a HOOK | Stay on the planet, You hooked it, Snap hook, Duck hook, Shut the face, Turned it over. A lot. |
| Chunked | a swing that finishes under 60% of where it was going, and at least 10 m short: the pin, or the club's full carry from that lie when the pin is further (12.1) | Chunked it, Laid the sod over it |
| Long drive | driver off the tee that finishes at least 1.15x its 100% carry (with the power upgrades): about 282 yd with no upgrades. A pure 100% drive on flat ground runs about 265, so it takes a bigger swing or help from wind or slope | Mashed, Sent it, That's a cart ride |
| Stuck it | a shot from 30 m (33 yd) or more that finishes on the green within 3 m (10 ft) of the pin | Dotted, Stuck it, Kick-in range |
| Skulled | a swing that finishes off the green at least 25% of the pin's distance past the pin, and at least 15 m past (12.1) | Skulled it, Worm burner |
| Putt way long | past the hole by 2.4 m (8 ft) or more, and by at least 35% of the putt's length | Hammer hands, Easy, big dog, Bring a lunch |
| Putt short | short by 0.9 m (3 ft) or more, and by at least 25% of the putt's length | Never up, never in, Hit it, Alice |
| Holed | a hole-out from off the green, or a putt from 1.8 m (6 ft) or more | Drained, Wet, Cash, Bottom of the cup |

- **Where they show:** pure, slice and hook replace the headline of the toast at contact ("FLUSHED IT · PURE", "SNAP HOOK · HOOK · OVERSWING"). Long drive, stuck it, chunked and skulled replace the headline of the toast when the ball stops; the shot shape moves into the line under it with the carry and total. Putts show the callout as the headline with "22 ft long" under it. Holed puts the line in the score popup: "BIRDIE / DRAINED · +40 COINS".
- A pure drive can get two: "Flushed it" at contact and "Sent it" when it stops.
- **Round 12.1 (Taylor's change):** chunked and skulled are now about where the ball ends up, not how it was struck: chunked is a bad short shot, skulled a bad long one past the pin. The slow-tempo trigger is gone (a slow-tempo swing still says SLOW TEMPO, as before), and so is the low-flight rule. A shot that hits a tree never gets either, and neither do putts.
- Long lines get a slightly smaller size and wrap onto two lines: "YOU'RE AN ABSOLUTE STICK PIECE" fits a 360 px wide phone in two lines.

## Adding lines
- All the lines are in `CALLOUTS` in game.js, one list per kind. Add a line to a list and rebuild. The thresholds are `FEEL.callout`.
- Each shot records which kinds it got in `G.shot.calls` (for example `['pure', 'longDrive']`), so the crowd reactions in a later round can react to the same outcomes.

## Tests
- `test/callouts12.js` (new): staged shots on a tour hole through the real `takeShot` and the real toasts: pure "FLUSHED IT · PURE", hook "SHUT THE FACE · HOOK", slice "HELLO, PARKING LOT · SLICE", a driver at 30% (115 yd) "LAID THE SOD OVER IT", a slow-tempo drive now just "STRAIGHT · SLOW TEMPO", a wedge from 55 m flown to 109 yd "SKULLED IT", a 112% drive "SENT IT" (312 yd), a wedge from 55 m to the pin "KICK-IN RANGE", a putt 22 ft long "EASY, BIG DOG", 15 ft short "NEVER UP, NEVER IN", 4 ft long stays "4 ft long", a holed 3 m putt "CASH · +250 COINS". 3,000 random draws: no line twice in a row, all 38 lines used; one list drawn 500 times in a row still never repeats. The longest line fits at 360 and 393 px. No page errors.
- `test/savecompat11.js` against the round 11 site: round 11 saves (a round half played on Augusta and on a generated course) load with nothing changed.
- `test/app4.js` (install, offline, update) passes.
- Not re-run: course, swing, putting and sound tests (none of that changed). Frame time isn't affected: the callouts are the same toast card as before, with different words.

## Only the phone can tell
1. Do the lines read well at the speed they show (1.7 s at contact, 2.4 s at the end)?
2. Does "Mashed" / "Sent it" come up about as often as feels right? If it's too rare or too common, the number is `FEEL.callout.driveK`.
3. Does "Hammer hands" fire on the putts that deserve it, and not on a normal lag putt that runs a bit by?
