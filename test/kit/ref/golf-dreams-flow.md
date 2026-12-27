# Golf Dreams' flight, roll, putts and shot-to-shot flow (round 19, 2026-12-27)

Same two clips as `golf-dreams-swing-diff.md` (recording-1 81 s, recording-2 42 s, 588x1280, 60 fps, silent), re-read frame by frame for what that analysis didn't cover. Frame numbers are 0-based in decoding order (`ffmpeg -fps_mode passthrough`), times from ffprobe. Labels as before: **[measured]**, **[inferred]**, **[guess]**.

How: the club button at the bottom (blue) marks when the player can aim; the green tracer's pixel count marks the flight (its biggest one-frame drop after the peak is the first bounce, checked by eye on every shot); the live distance label next to the ball ("264 yds") gives carry, roll and when the ball stops (its last change); on putts the flag's size on a camera that rides with the ball gives the speed profile, scaled by the label. Scripts: `/home/user/work/feel/scripts` in the round 19 session (decode, timeline, tracer, land, strip, flag); the pictures are in `gstick-golf/round-19/feel/`.

Caution: Golf Dreams has a fast-forward button (two arrows). It showed during recording-1's driver (4.70 s hang for 273 yd: left out), 9-iron and some putts; whether it was pressed can't be seen.

## Full shots [measured]

| Shot | Contact | First bounce | Hang | Carry | Rest (label stops) | Roll | Next address | Rest -> address |
|---|---|---|---|---|---|---|---|---|
| rec-2 driver | 4.417 s | f702 11.70 s | 7.28 s | 264 yd | f834 13.90 s | 19 yd in 2.2 s | f868 14.485 s | 0.4-0.55 s |
| rec-2 3-wood | 19.35 s | f1522 25.40 s | 6.05 s | 223 yd | ~f1782 29.7 s | 26 yd in 4.3 s (through a green) | f1805 30.17 s | 0.3-0.4 s |
| rec-1 3-wood (par-3 tee) | 4.02 s | f654 10.90 s | 6.88 s | 238 yd | ~f800 13.3 s | 11 yd in 2.5 s | f936 15.61 s | ~2.2 s (only long one) |
| rec-1 3-wood | 54.80 s | f3672 61.49 s | 6.69 s | 229 yd | ~f3800 63.6 s | 18 yd in 2.1 s | f3814 63.86 s | 0.1-0.3 s |
| rec-1 driver (fast-forward showing) | 43.20 s | f2860 47.90 s | (4.70 s) | 273 yd | ~f2925 48.9 s | 17 yd in ~1.1 s | f2939 49.25 s | 0.15-0.25 s |
| rec-1 9-iron (fast-forward showing) | 65.78 s | f4279 71.62 s | (5.84 s) | 128 yd | – | – | f4345 72.74 s | – |

- Hang per 100 yd of carry: 2.76 s (driver), 2.71-2.92 (3-woods). Ours (engine, flat): driver 2.72, so flight time matches.
- Roll: Golf Dreams' ball leaves the first bounce fast (driver: ~13 m/s for ~0.3 s; label 264 -> 267 yd in 0.23 s, 271 at +0.5 s, 279 at +1.3 s, 283 at +2.2 s) and slows at roughly 6 m/s2. Ours (engine, flat fairway, Round 18.1): 22.5 m/s at landing, 7.9 m/s after the first bounce, then ~1.2 m/s2 for ~4 s: 17.8 yd in 4.9 s. Same distance, about twice the time.
- Horizontal speed before landing: ~12.8 m/s (7 yd in the last 0.5 s); 29 m/s at 3 s.
- Camera in flight: still for 0.82 s, then a one-frame cut to a chase view behind and above the ball that rides with it. The ball sits in the lower middle: 0.41 of the screen height from the top right after the cut, 0.49 / 0.59 / 0.69 / 0.75 at 25 / 50 / 75 / 100% of the hang, 0.48-0.56 of the width throughout. After landing the camera keeps creeping along (the ball drifts ~0.3 px a frame on screen), then cuts to the next address.
- Apex time can't be read: the camera chases the ball, so the ball's height on screen isn't its height.

## Putts [measured unless marked]

| Putt | Stroke (UI hides) | Rolled | Next address | Stroke -> address |
|---|---|---|---|---|
| rec-2, 20 yd | 34.54 s | ~17-18 yd (label 18) | 37.07 s | 2.52 s |
| rec-1, 23 yd | 22.53 s | ~16 yd | 25.10 s | 2.57 s |
| rec-1, 7 yd | 29.62 s | ~4 yd | 31.70 s | 2.08 s |
| rec-1, 3 yd | 33.98 s | ~2 yd | 34.88 s | 0.90 s |
| rec-1, 76.5 s | 76.51 s | ? | 78.03 s | 1.52 s |
| rec-2, 3 yd (holed) | 39.66 s | holed ~0.3 s after the stroke | card 40.37 s | – |
| rec-1, 1 yd (holed) | ~36.3 s | holed ~0.17 s after | card 36.63 s | – |

- Pace [inferred, scale ±30%]: the 20 yd putt rolled ~16.5 m in ~2.5 s: about 13 m/s off the putter, slowing ~5 m/s2 (constant-deceleration fit of the flag's growth, residual 1.5-6%). Ours: a real stimp 11 green, 0.5 m/s2 (20 ft 4.5 s, 40 ft 6.6 s). Golf Dreams' putting is arcade-fast; ours is real.
- The cut to the next address comes 0.2-0.4 s after the label stops, with the camera still creeping.
- Camera: on longer putts it drops low behind the ball at the stroke and rides along toward the hole (the flag grows ~4x over the 20 yd putt); on 1-3 yd putts it stays. Ours stays at the address spot and turns to watch.
- Hole-out to card: 0.45-0.5 s and 0.35-0.4 s from the drop. No orbit of the cup.

## Hole to hole [measured]

- recording-1: card at 36.63 s, Continue pressed ~37.5 s, a 2.3 s loading screen (37.58-39.85 s), then the next tee's address view at once. recording-2 opens on ~1 s of a hole overview before its address view.

## What feel.js now checks against these (ref/golf-dreams.json)

`flight.driver.hang_s`, `hang_per_100yd_s`, `rollout_fw_yd`, `land_to_rest_s`, `roll_mean_mps`; `camera.driver.ball_y_25/50/75/100`, `hold_after_rest_ms`, `rest_to_address_ms` (all clubs), `contact_to_address_ms`, `holed_to_card_ms`, `next_hole_intro_ms`, `hole_transition_ms`; `putt.<ft>ft.stroke_to_address_ms`, `rest_to_address_ms`, `cam_travel_share`. New in feel.js without a Golf Dreams number: `camera.<club>.turn_step_dps` / `turn_step_back_dps` (frame-to-frame jumps in the camera's turn: hitches), `turn_max_dps`, `speed_step_mps`.

`camera.<club>.move_ms` carries `decision`: Taylor chose round 16.2's continuous move (hold 0.2 s, 2.4 s move) over Golf Dreams' 0.8 s hold and cut, so it's reported as info with Golf Dreams' 817 ms beside it.
