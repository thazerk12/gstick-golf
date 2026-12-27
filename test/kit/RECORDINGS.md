# Recordings for the feel tester

What to record so `feel-extract.py` can fill the `null`s in `ref/golf-dreams.json`. Feel and play only: the clips are measured for timing, physics, camera and sound timing. No Golf Dreams art, UI or sound goes into the game.

## Phone settings (every clip)

- **Low Power Mode off.** (Round 9's clips had it on: Golf Dreams ran about 50 fps, our page 30.) One extra clip with it on is useful, see R2.
- **Screen recording from Control Center.** There's no frame-rate setting for it; as I understand it iOS records the screen at up to 60 fps. The extractor reads each frame's real time either way, so a ProMotion phone is fine.
- **Portrait**, the way you play.
- **Sound on**, silent switch off, volume about half, the recording's microphone off (the game's own sound records without it). The strike, landing and cup sounds give the exact contact and bounce times.
- **Do Not Disturb on** (no banners), screen brightness fixed, no other app's audio playing.
- **Same phone, same settings for Golf Dreams and for our game.**

## How to film each shot

- Start recording, wait **2 seconds at address without touching** the screen, then swing. The still start is how the extractor finds the backswing.
- After the ball stops, **don't tap anything for 3 seconds**, so we see how long the game holds the view before it moves on. Then let it go to the next shot by itself; if it needs a tap, tap once, straight away.
- One shot per clip is easiest. A long clip is fine too; say the time of each shot in the file name or a note.
- Flat ground and no wind where the game lets you choose (a practice range or the first tee is ideal).
- Write down what the game shows after each shot (carry, total, putt length) in the file name or a note: we can't read Golf Dreams' numbers automatically.
- Name the files like `gd-driver-1.mp4`, `ours-driver-1.mp4`.

## The clips

| # | Clip | How | Fills (ref keys) |
|---|---|---|---|
| R1 | A full round (or 3-4 holes) | Play normally, LPM off | `fps.app_normal`, a sanity check for everything below |
| R2 | 30 s of any play with **LPM on** | Optional | `fps.app_low_power` (round 9 said ~50) |
| D | Driver, full swing ×3 | Full pull, a normal flick | `swing.driver.*downswing*`, `top_hold_ms`, `follow_ms`, `camera.driver.*`, `flight.driver.hang_s`, `apex_time_s`, `carry_yd`, `rollout_fw_yd`, `sound.driver.*` |
| D-q | Driver, very quick flick ×2 | Snap it up as fast as you can | how the swing copes with a fast thumb (`quick_cross_to_contact_ms` with clip H) |
| I | 7-iron, full ×3, ideally onto a green | | `swing.7iron.*`, `camera.7iron.*`, `flight.7iron.*` incl. `rollout_green_yd` |
| W | Wedge, full ×2 (most-lofted full wedge) | | `swing.wedge.*`, `flight.wedge.*` |
| Wh | Wedge, half swing ×2 | Pull about halfway | `flight.wedge_half.*` |
| C | Chip from just off the green ×2 | | chip roll-out, camera on short shots |
| P5, P10, P20, P40 | Putts of 5, 10, 20 and 40 ft ×2 each, as flat as you can find | Note the length the game shows | `putt.Nft.roll_s`, `half_dist_frac`, `rest_to_address_ms`, `swing.putter.downswing_ms` |
| S | A big slice and a big hook ×1 each | Swipe hard sideways | how far offline, the camera on a curving ball (annotate by hand) |
| T | A shot into a tree ×1 | | tree bounce and sound (annotate by hand) |
| H | A holed putt, then on to the next hole | Tap through any score screen at once | `sound.cup_after_drop_ms`, `camera.holed_to_card_ms`, `camera.hole_transition_ms`, `sound.score_after_holed_ms` |
| Hand | **Optional:** a second phone filming your thumb and the screen together, slow-motion (240 fps), for D, I and P10 | Prop the second phone so the playing phone's screen and your thumb are both sharp | `swing.*.back_lag_ms`, `transition_ms`, `cross_to_contact_ms`: anything that needs the thumb |

**Then the same set in our game**, on the same phone, same settings, from the home-screen app (the version on screen in the menu, e.g. "Round 11"). That gives a like-for-like comparison: the same extractor on both, `--vs` prints them side by side. Our own numbers off the phone also check what the headless tests can't see (real frame rate, real audio latency).

## What can't come from a screen recording

- Launch angle, ball speed and descent angle, unless Golf Dreams shows them. Leave them `null`.
- Anything about the thumb (lag, transition, how long after the thumb crosses the ball goes): only clip Hand.
- Sound latency on the phone itself: the recording's sound and picture can be a frame apart. Treat sound numbers within ±20 ms as "on the frame".

## Turning a clip into numbers

```
python3 test/kit/feel-extract.py gd-driver-1.mp4 --shot driver_full --template ann.json --sheet sheet/ -o gd-driver-1.json
# look at sheet/*.png (numbered thumbnails round each guess); fix any frame in ann.json "frames", add "values" (carry, total)
python3 test/kit/feel-extract.py gd-driver-1.mp4 --ann ann.json -o gd-driver-1.json --merge test/kit/ref/golf-dreams.json
# writes test/kit/ref/golf-dreams.new.json with the nulls filled; check it, then replace golf-dreams.json
python3 test/kit/feel-extract.py ours-driver-1.mp4 --game ours --ann ann-ours.json -o ours-driver-1.json --vs gd-driver-1.json
```

Shot names for `--shot`: `driver_full`, `7iron_full`, `wedge_full`, `wedge_half`, `chip`, `slice`, `hook`, `tree_hit`, `putt_5ft`, `putt_10ft`, `putt_20ft`, `putt_40ft`, `hole_out`, `round`, and `hand_driver` / `hand_7iron` / `hand_putter` for the thumb clips (annotated by hand). `--lpm` marks a Low Power Mode clip.
