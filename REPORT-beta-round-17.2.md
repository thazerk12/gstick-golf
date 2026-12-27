# G$tick Golf: beta round 17.2 report (the crowd cam)

Built on round 17.1. Your note: the speech bubbles should pop up next to the people, maybe with quick camera cuts to the crowd for a comment, without getting in the way. The menu reads "Round 17.2".

## What changed

1. **The crowd cam.** When a patron has something to say about your shot, the camera cuts to them about half a second after the ball stops (about a second after a hole-out, so the banner shows first). Their bubble pops up right by their head, they cheer or point, and the camera cuts back to your ball. A cut lasts about 2 to 3 seconds.
2. **Never in the way of a shot.** Cuts only happen after a shot or a hole-out, never during the flyover, at address or during the swing. The game waits for the cut, so you lose nothing.
3. **Rare.** At most one cut a hole, plus one for a big moment (an eagle, an ace or a long putt). Some holes have none.
4. **Tap to skip.** One tap ends the cut and goes straight back to your ball.
5. **Picking who talks.** The game picks someone near the ball (or the cup at a hole-out) and only cuts if nobody and no tree blocks the view of them. If nobody fits, the bubble shows the round 17 way instead.
6. **The setting.** Pause → Patron chatter now has three choices: **Crowd cam** (the new default), **Bubbles** (round 17's bubbles over the course) and **Off**.

## Please look on your phone

1. Play a few tour holes at Augusta. Do the cuts feel quick and fun, or too often or too slow?
2. Hole a putt for birdie or better and see the hole-out cut.
3. Try Pause → Patron chatter → Bubbles and Off to compare.

## Notes

- Tested in the no-browser rig with a real 3D renderer: cuts at Augusta, TPC Sawgrass and Franklin Bridge after a drive and at a hole-out, the settle timer held during the cut, the camera came back, a tap skipped, 0 errors. Crowd placement checks, the tour holes test, the smoke round, the bag and shop tests all passed.
- Old saves with Patron chatter On become Crowd cam; Off stays Off.
