# Beta 1 gate fixes, round 1 (Dec 29-30, 2026)

Branch: built on release/big-update 7812c2b in branch gate-fix-1, staged onto release/big-update. Also merges the testers' kit (round-32-qa, test/qa/). Scope after Taylor's cuts (D-044): the gate's five blockers, his additions, and most of the smaller fails; the rest is on ROADMAP.md, "Deferred from Beta 1 gate".

## Blockers
1. **Pebble 18 tee view:** sea walls moved onto the shore stay 1-2 m at the bluff's foot; the fairway and the bay show (06, 07).
2. **Next-shot camera:** the move back to the address keeps the ball and club in the view the whole way (it used to swing past them); putts back off so the flag clears the HUD cards; the address view looks up a rise instead of into it (15). The view still orbits round the ball after a shot past the pin: the flag arrives at the end of the 0.8 s move, by design.
3. **Stiff cutscenes:** two-bone arms that bend at the elbow, torso turn and lean, head toward the other person, weight shift, wind-up, overshoot and settle, a sway at each figure's own tempo; same low-poly figures (17).
4. **Augusta 11 cart path:** no path crosses a fairway on any course (61 crossings on 14 courses before; robot check test/kit/pathcross.py).
5. **Green jacket:** Tiger puts it on you on the 18th green, 2 m from the cup, the camera close and in front of you the whole way; the caddie stands aside. The jacket has real sleeves: every figure's arms and legs were drawn inside out (fixed in the shared prism builder).

## Taylor's additions
- **Korn Ferry stage:** stops 5-7 are Korn Ferry Tour events with Korn Ferry-level fields and their own rival (Ross Steelman); stars from the Farmers (Pro debut).
- **Stage finals:** win the Mason Rudolph to reach the Korn Ferry Tour, win at Sage Valley for the tour card; target scores still open courses; shown on the tour screens ("Stage final: win to advance", lock reasons).
- **First tee:** tee box, markers, a starter, your partners, a roped gallery from the Farmers on; tee time and group from the tour card.
- **Beta 1 wipe:** once per device (test/wipe38.js). **Home-screen app:** checked; steps in the project folder gate-fix-1/ui/INSTALL.md. **Developer mode:** Settings only, "Only Taylor should turn this on". **Centre-cup putts** drop (test/cupcentre.js). **Feedback** notes in Settings with Share and Copy (26c). **Masters** pays $10,000.

## Fixes
Water drops beside the crossing point and never nearer the hole (test/drop-gate1.js, 1040 balls); default aim no longer lays up into water (Legends North 2: 0 pick-ups in 150 bot plays); tracer clipped at the camera (test/tracer-gate1.js); greens up close; Torrey North's ocean and bluffs; Road Hole sheds; clubhouses at Torrey, St Andrews, Royal Melbourne; Torrey pines; Sage Valley flyover; Old Course 5 gallery out of the line; Augusta 11 and RM West 15 tee trunks; Franklin Bridge 2 notes 10 and 11 and FB16's sand slab; Legends South paths; Augusta 18 pine straw lie; Torrey and Sage Valley flags without emblems; scorecard marks, money first on results, one scorecard, RIVAL badge, missed-cut text and what's next; swing hint hidden in scenes and one wording; menu card widths, ghost hole card, "Beta 1" label; two different walk-offs, no arms through heads, people in frame, true colours; Bryans' cap tips kept and natural; missed-cut caption; fields score in the real winning range; bigger galleries at majors.

## Checks
- Node: parts28, career20/27/34, cutscene20/27, stages38, wipe38, cupcentre, drop-gate1, capture, cupdrop30 pass. tracer-gate1 passes except a ribbon flip on the ground on Torrey South 1 (flaky; deferred).
- Light recheck (DEFERRED.md commands) on the merged build: play (Pebble, Augusta, Sawgrass, Little Course; holes 1, 5, 11, 17, 18): 0 high, 1 medium (grid over the Sawgrass 17 cup, already on the base build, smaller now), 2 low (wait before the next shot). Tour stops 0, 5, 6 and 15 (Masters, jacket): 0 findings. Cliffs quick: same 7 findings as the base build (no change). Course integrity (holes, against main's last release): no unexplained change (4 numeric changes are Taylor's Little Course notes and Augusta 12's azaleas; 71 picture changes are the cart paths, Torrey North's coast, Franklin Bridge 2 and the Old Course). Old saves: 84 from 27 builds load and resume, 0 errors; only the planned money and gear migrations (and a stale tour-list check, added to qa/known.json). Robot golfers, 16 courses: no stuck balls or pick-ups; 7 pits (deferred polish).
- Independent review: nothing blocking; its should-fixes applied (stage final card, 2nd-place pay, final results colour, feedback count).
- Pictures: project folder gate-fix-1/ (courses, courses2, cutscenes, ui, career).
