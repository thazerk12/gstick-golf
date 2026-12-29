// G$tick Golf: the pros you meet on the tour (round 27). Pure data and choice, no drawing: each pro's low-poly look (colours, build,
// hat), who you meet at each stop (one pro per cutscene, before and after rounds only, never during play: Taylor, Dec 28, F-028),
// what each one says (one or two short lines in his own manner), and your rival's lines. Runs in the browser (window.Pros) and in
// Node (require). The lines are written for the game: they are not quotes, and nothing here says a real player ever said them.
// Looks are colours and shapes only: no faces, logos or marks.
(function (root) {
  'use strict';

  /* ---------- the looks (the cutscene figure's options: w width, h height, belly, hat cap / flat / visor / null, hairLong,
     col colours as 0xRRGGBB). The first seven are round 21's, unchanged; the four new pros (Taylor, Dec 28) each get a build,
     a hat and an outfit nobody else wears, so the cast reads apart at a glance (IMMERSION-IDEAS, pros look v2) ---------- */
  const LOOKS = {
    george: { name: 'G. Bryan', full: 'George Bryan', w: 0.95, h: 1.05, belly: 1.0, hat: 'cap', col: { skin: 0xF1C9A5, shirt: 0x2E7D4F, pants: 0xF4F1EA, hat: 0xF4F1EA, shoes: 0xFFFFFF, hair: 0x3A2A1E, belt: 0x2A2420 } },
    wesley: { name: 'W. Bryan', full: 'Wesley Bryan', w: 1.1, h: 0.94, belly: 1.15, hat: 'visor', col: { skin: 0xEBC09A, shirt: 0xF4F1EA, pants: 0x2E7D4F, hat: 0x2E7D4F, shoes: 0x3A2B22, hair: 0xC9A867, collar: 0x2E7D4F, belt: 0xF4F1EA } },
    rose: { name: 'J. Rose', full: 'Justin Rose', w: 0.93, h: 1.06, belly: 0.95, hat: null, col: { skin: 0xF4D2B3, shirt: 0x24395E, pants: 0xA9B0B6, shoes: 0xF4F1EA, hair: 0x8E8578, belt: 0x1E1E1E } },
    spieth: { name: 'J. Spieth', full: 'Jordan Spieth', w: 1.0, h: 1.0, belly: 1.05, hat: 'cap', col: { skin: 0xE6B892, shirt: 0x9CC3E0, pants: 0x2A3550, hat: 0xF4F1EA, shoes: 0xFFFFFF, hair: 0x6A4A2E, belt: 0xF4F1EA } },
    scheffler: { name: 'S. Scheffler', full: 'Scottie Scheffler', w: 1.1, h: 1.07, belly: 1.05, hat: 'cap', col: { skin: 0xF1C9A5, shirt: 0xF4F1EA, pants: 0x1E1E1E, hat: 0x24395E, shoes: 0x1E1E1E, hair: 0x2E2018, belt: 0x1E1E1E } },
    fowler: { name: 'R. Fowler', full: 'Rickie Fowler', w: 0.95, h: 0.97, belly: 0.95, hat: 'flat', col: { skin: 0xE0AC85, shirt: 0xF07A1E, pants: 0xF07A1E, hat: 0xF07A1E, shoes: 0xFFFFFF, hair: 0x4A3122, belt: 0xFFFFFF } },
    tiger: { name: 'T. Woods', full: 'Tiger Woods', w: 1.03, h: 1.0, belly: 1.0, hat: 'cap', col: { skin: 0xA0663F, shirt: 0xC8102E, pants: 0x141414, hat: 0x141414, shoes: 0x141414, sole: 0xF4F4F0, hair: 0x141414, belt: 0x141414 } },
    // round 27: tall and lean, black cap, a pale grey polo, black trousers
    schauffele: { name: 'X. Schauffele', full: 'Xander Schauffele', w: 0.97, h: 1.04, belly: 0.95, hat: 'cap', col: { skin: 0xE4B48C, shirt: 0xC9CED3, pants: 0x1E1E1E, hat: 0x1E1E1E, shoes: 0xFFFFFF, hair: 0x2A1C14, belt: 0x1E1E1E } },
    // compact, white cap, a deep teal polo, white trousers
    morikawa: { name: 'C. Morikawa', full: 'Collin Morikawa', w: 0.94, h: 0.96, belly: 0.95, hat: 'cap', col: { skin: 0xE2B48E, shirt: 0x1F7A7A, pants: 0xF4F1EA, hat: 0xF4F1EA, shoes: 0xFFFFFF, hair: 0x141414, belt: 0x1F7A7A } },
    // solid build, navy cap, a white polo with a navy collar, navy trousers
    matsuyama: { name: 'H. Matsuyama', full: 'Hideki Matsuyama', w: 1.07, h: 0.98, belly: 1.12, hat: 'cap', col: { skin: 0xE3B28A, shirt: 0xF4F1EA, pants: 0x1F2A4A, hat: 0x1F2A4A, shoes: 0x1F2A4A, sole: 0xF4F4F0, hair: 0x141414, collar: 0x1F2A4A, belt: 0x1F2A4A } },
    // no hat and his hair long to the collar, an olive polo, charcoal trousers
    fleetwood: { name: 'T. Fleetwood', full: 'Tommy Fleetwood', w: 1.02, h: 1.03, belly: 1.0, hat: null, hairLong: true, col: { skin: 0xF0C8A4, shirt: 0x6B7F3A, pants: 0x3A3D42, shoes: 0xF4F1EA, hair: 0x6E4E30, belt: 0x3A3D42 } },
  };

  /* ---------- who you meet (by stop id). intro: on the first tee before round 1. walkoff: off the last green after the final
     round. An array picks one by the event's seed. The Masters opens with Tiger ("Big dog." Taylor's idea), then a second short
     scene with Matsuyama welcoming you to Augusta (welcome); Tiger puts the jacket on you if you win. The new pros each have
     one stop: Fleetwood at the Australian Open, Schauffele at the PGA Championship, Morikawa at Cypress Point, Matsuyama at
     Augusta. Royal Melbourne West has no scene ---------- */
  const CAST = {
    'grey-oaks': 'george', santaluz: 'wesley', 'sage-valley': ['george', 'wesley'], farmers: 'rose', 'us-open': 'scheffler',
    'aus-open': 'fleetwood', players: 'fowler', open: 'spieth', pga: 'schauffele', cypress: 'morikawa', masters: 'tiger',
  };
  const WELCOME = { masters: 'matsuyama' };
  const RIVAL_KEY = 'fowler', RIVAL_NAME = 'Rickie Fowler';

  /* ---------- the lines. intro: before round 1. walkoff: after the final round, by how you did (won / good: top 10 or the
     target beaten / poor). Short, friendly, in each one's manner, and never during play ---------- */
  const LINES = {
    george: {
      intro: ['First pro event. Let\u2019s see what you\u2019ve got.', 'Big crowd for a first tee. Swing easy and enjoy it.'],
      won: ['You won it! That was unreal to watch.'], good: ['Solid week, man. You belong out here.'], poor: ['Rough one. Shake it off, there\u2019s always next week.'],
    },
    wesley: {
      intro: ['We\u2019ve been hearing about you. Have some fun out there.', 'Fairways and greens. That\u2019s the whole plan.'],
      won: ['A win! Let\u2019s go, that was awesome.'], good: ['Really good golf this week.'], poor: ['Not your day. Happens to everybody.'],
    },
    rose: {
      intro: ['Welcome to Torrey. The rough\u2019s thick, so do stay out of it.', 'Lovely morning. Play your own game today.'],
      won: ['Well played. That\u2019s a proper win.'], good: ['Lovely playing this week.'], poor: ['Torrey bites everyone. Chin up.'],
    },
    scheffler: {
      intro: ['U.S. Open week. Par\u2019s a good score here.', 'Stay patient. This place rewards patience.'],
      won: ['Great stuff. You earned every bit of that one.'], good: ['Nice battling out there. That\u2019s a tough test.'], poor: ['This course is hard on everybody. You\u2019ll be back.'],
    },
    fleetwood: {
      intro: ['Lovely day for it. Enjoy the sandbelt.', 'These greens are quick. Keep it below the hole.'],
      won: ['Brilliant. Absolutely brilliant.'], good: ['Good stuff, mate. Really good.'], poor: ['Not your week. Happens to all of us.'],
    },
    spieth: {
      intro: ['The Old Course. Mind the pot bunkers.', 'Use the ground out here. It\u2019s links golf.'],
      won: ['Winning at the home of golf. Enjoy this one.'], good: ['Great week at St Andrews.'], poor: ['The wind won this one. Next time.'],
    },
    schauffele: {
      intro: ['Pebble Beach, best walk in golf. Good luck out there.', 'Four rounds is a long time. One shot at a time.'],
      won: ['Major champion. Congrats, seriously.'], good: ['Good week. That\u2019s a major you hung around in.'], poor: ['Tough one. Majors take a while to figure out.'],
    },
    morikawa: {
      intro: ['Cypress Point. Wait till you see 16.', 'Iron play wins out here. Pick your spots.'],
      won: ['Clean golf. That was fun to watch.'], good: ['Nice ball striking this week.'], poor: ['This course makes you think. You\u2019ll get it.'],
    },
    tiger: {
      intro: ['Big dog.'],
      won: ['Well done.'], good: ['Good week. Come back next April.'], poor: ['Augusta humbles everybody.'],
      jacket: ['Welcome to the club.'],
    },
    matsuyama: { welcome: ['Welcome to Augusta. Enjoy every hole.'] },
    // the rival's own scene is his home stop, Sawgrass; his intro there changes with your head-to-head
    fowler: {
      intro: ['Sawgrass. Hit the island on 17 and you\u2019ll be fine.'],
      introAhead: ['You\u2019ve had my number lately. Not this week.'], introBehind: ['My place this week. Try to keep up.'],
      won: ['Okay, you got me at Sawgrass. That one stings.'], good: ['Good week. Still keeping score, though.'], poor: ['Tough week. I\u2019ll see you at the next one.'],
    },
  };
  // the rival after an event you both played (the results screen): first meeting, then by who finished ahead and the count
  const RIVAL = {
    first: ['So you\u2019re the new one everybody\u2019s talking about. See you up the road.'],
    firstBeat: ['First time we play together and you beat me? Alright. I\u2019ll remember that.'],
    beat: ['You got me this week. Enjoy it.', 'Again? Alright, I\u2019m paying attention now.', 'You\u2019re making this a habit.'],
    lost: ['Close one. Get me next time.', 'That one\u2019s mine. See you at the next stop.', 'Good battle. I just had a little more this week.'],
    even: ['Dead level with you. We\u2019ll settle it next week.'],
    bothCut: ['We both went home early. Let\u2019s not make that a habit.'],
    masters: ['You beat me at Augusta. That\u2019s the one that counts.'],
  };

  /* ---------- choosing ---------- */
  function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const pick = (arr, seed) => (arr && arr.length ? arr[hashStr(String(seed || '')) % arr.length] : null);
  // who you meet at a stop for this kind of scene (intro / walkoff / welcome): a key of LOOKS, or null
  function cast(stopId, seed, kind) {
    if (kind === 'welcome') return WELCOME[stopId] || null;
    let k = CAST[stopId]; if (!k) return null;
    if (Array.isArray(k)) k = pick(k, seed);
    return k;
  }
  // how a final result reads for a walk-off line: won, good (top 10 or target met), poor
  const how = (r) => (!r ? 'good' : r.won ? 'won' : (r.pos && r.pos <= 10) || r.passed ? 'good' : 'poor');
  // the line the pro says in a scene: kind 'intro' | 'welcome' | 'walkoff' | 'jacket'; res is the event's result for a walk-off;
  // rival is the career's head-to-head ({ wins, losses }) for the rival's own intro, or this event's meeting (Career.rivalMeet) for
  // his walk-off, which then follows who finished ahead (so it agrees with his line on the results screen)
  function line(key, kind, seed, res, rival) {
    const L = LINES[key]; if (!L) return null;
    if (kind === 'walkoff' && key === RIVAL_KEY && rival && (rival.beat || rival.lost)) return pick(rival.beat ? L.won : L.good, seed + ':w');
    if (kind === 'walkoff') return pick(L[how(res)] || L.good, seed + ':w');
    if (kind === 'intro' && key === RIVAL_KEY && rival && rival.met) {
      if (rival.wins > rival.losses && L.introAhead) return pick(L.introAhead, seed);
      if (rival.losses > rival.wins && L.introBehind) return pick(L.introBehind, seed);
    }
    return pick(L[kind], seed + ':' + kind);
  }
  // round 31: each stage of the tour has its own rival (Career.STAGE_RIVALS), so each has his own lines; Rickie keeps RIVAL above
  const RIVALS = {
    junior: {
      first: ['Didn\u2019t know you could play. Guess I\u2019ll have to try now.'], firstBeat: ['You beat me on my own course? Not happening twice.'],
      beat: ['Fine, you got me. Next one\u2019s mine.', 'Again? Okay, I\u2019m actually trying next time.', 'You\u2019re getting annoying, you know that?'],
      lost: ['Told you. See you at the next one.', 'Close, but not close enough.', 'Practice those putts and we\u2019ll talk.'],
      even: ['Tied. That means we play again.'], bothCut: ['That was ugly for both of us.'],
    },
    bryan: {
      first: ['Welcome to the big boys\u2019 events. We\u2019ll be watching.'], firstBeat: ['You beat a Bryan your first week up. Respect.'],
      beat: ['Alright, that one goes on the channel.', 'Twice now. We\u2019re filming a rematch.', 'You\u2019ve got our number right now.'],
      lost: ['Brothers one, you zero. Come find us next week.', 'Good fight. We just had the putter going.', 'That\u2019s a highlight for us, not you.'],
      even: ['Dead level. We\u2019ll call that a draw for the video.'], bothCut: ['Nobody\u2019s posting this week.'],
    },
    kft: {   // Beta 1 gate: the Korn Ferry Tour's rival (Career.KFT_RIVAL)
      first: ['Everybody out here wants the same card. Good luck.'], firstBeat: ['You beat me in your first Korn Ferry start? Noted.'],
      beat: ['Alright, you got me. Long season.', 'Twice now. I\u2019m paying attention.', 'You keep doing that and you\u2019ll be on the big tour before me.'],
      lost: ['That\u2019s how it goes out here. See you next week.', 'Close. One more putt and it\u2019s yours.', 'Good fight. The card isn\u2019t going to give itself away.'],
      even: ['Same number. We\u2019ll settle it next week.'], bothCut: ['Rough week for both of us.'],
    },
    scheffler: {
      first: ['Good playing. Majors are a long week. See you at the next one.'], firstBeat: ['You beat me at a major. That doesn\u2019t happen much.'],
      beat: ['Well played. I\u2019ll go do some work.', 'You were better than me this week. Again.', 'I\u2019m taking notes on you now.'],
      lost: ['Solid week. Keep putting yourself there.', 'Close. One or two shots is all it is.', 'Good battle. Majors reward patience.'],
      even: ['Same number. Good test.'], bothCut: ['Tough week for both of us. Back to work.'],
    },
    tiger: {
      first: ['Augusta\u2019s a different animal. You hung in there.'], firstBeat: ['You beat me here. Not many can say that.'],
      beat: ['You earned that one.', 'Again? You\u2019ve learned this place.', 'You\u2019re the one to beat now.'],
      lost: ['This place takes time. Keep coming back.', 'Close. Augusta always wants one more shot.', 'Good fight. See you next April.'],
      even: ['Even. That\u2019s how it should be here.'], bothCut: ['Weekend off. Neither of us wanted that.'],
    },
    other: {
      took: ['You keep finishing just behind me. Looks like it\u2019s you and me now.', 'Three weeks running I\u2019ve beaten you. I think we\u2019re rivals.'],
      first: ['See you up the road.'], firstBeat: ['You got me this time.'],
      beat: ['You got me this week.', 'Okay, now we\u2019re even.', 'You\u2019ve turned it around.'],
      lost: ['Mine again. See you next week.', 'Close one. Get me next time.', 'Good battle. I had a little more.'],
      even: ['Level with you. Next week settles it.'], bothCut: ['We both went home early.'],
    },
  };
  const RIVAL_OF = { 'Ross Steelman': 'kft', 'Blades Brown': 'junior', 'Jackson Herrington': 'junior', 'George Bryan': 'bryan', 'Wesley Bryan': 'bryan', 'Scottie Scheffler': 'scheffler', 'Tiger Woods': 'tiger' };
  // the rival's line after an event (rm: Career.rivalMeet's result, with the rival's name), or null when no rival was playing
  function rivalLine(rm, stopId, seed) {
    if (!rm) return null;
    if (rm.name && rm.name !== RIVAL_NAME) {
      const L = RIVALS[rm.took ? 'other' : RIVAL_OF[rm.name] || 'other'];
      if (rm.took) return pick(L.took, seed);
      if (rm.first) return pick(rm.beat ? L.firstBeat : L.first, seed);
      if (rm.bothCut) return pick(L.bothCut, seed);
      if (rm.beat) return L.beat[Math.min(L.beat.length - 1, Math.max(0, rm.wins - 1))];
      if (rm.lost) return pick(L.lost, seed);
      return pick(L.even, seed);
    }
    if (rm.first) return pick(rm.beat ? RIVAL.firstBeat : RIVAL.first, seed);
    if (stopId === 'masters' && rm.beat) return pick(RIVAL.masters, seed);
    if (rm.bothCut) return pick(RIVAL.bothCut, seed);
    if (rm.beat) return RIVAL.beat[Math.min(RIVAL.beat.length - 1, Math.max(0, rm.wins - 1))];
    if (rm.lost) return pick(RIVAL.lost, seed);
    return pick(RIVAL.even, seed);
  }

  const api = { LOOKS, CAST, WELCOME, LINES, RIVAL, RIVALS, RIVAL_OF, RIVAL_KEY, RIVAL_NAME, cast, line, rivalLine, how };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Pros = api;
})(typeof window !== 'undefined' ? window : globalThis);
