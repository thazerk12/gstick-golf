# Round 35 report: My Bag and Pro Shop at a glance (Career & Economy)

Part 1 merged into release/big-update (PR #43), not main (D-020). Part 2 (club art) follows on its own branch.

## What changed for Taylor
- My Bag is a grid of tiles: "7 of 13 clubs · 6 open spots", each club with its carry, each open spot "+ Add a 7 iron". Tapping a + opens the shop on just the clubs for that spot, and a club's page says what buying it does ("your open 3 wood spot is filled: 179 yd, between your driver (208) and 4 hybrid (136)").
- No selling (D-029). Every club you buy stays in the locker, shown as tiles; tap one to swap it in.
- Shop: one card a row; the carry; "Compared with your driver (Qi4D Max, 208 yd):" and arrow chips ("▼ 17 yd shorter than yours", "▲ Straighter than yours on misses"). No sort picker. Steps are Forgiving / All-round / Players / Tour with four pips. Open spots as chips at the top.
- Club page: "This club vs yours" bars (distance in yards, straightness in words); every number behind "All the numbers".
- Felt background instead of stripes (round 36's shared kit will restyle).

## For the next rounds
- All in game/24-shop-bag.js; styles injected there (search "round 35"). SH.fill = the open spot the shop is filling; shopForSpot(slot); chipsVs(h, slot, build); vsBars; vsLine; bagTile; lockerRow (tiles, tap = B.equip).
- B.STEP_NAME = ['Junior', 'Forgiving', 'All-round', 'Players', 'Tour'].
- test/jsdom14.js (already retired in round 31) still looks for the old bag rows.
- Pictures: round-35/ (v1 first preview, v2 chips, v3 latest).
