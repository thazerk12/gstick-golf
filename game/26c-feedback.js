  /* ---- Beta 1 (Taylor, Dec 29: "a feedback option that my brother can type thoughts out on ... he can at some point hit copy and
     send to me"): Settings > Help > Feedback. Notes stay on this phone under their own key (the Beta 1 wipe leaves them alone),
     each stamped with the date and where you were. Share opens the phone's share sheet (Messages); Copy puts them on the clipboard.
     Nothing is sent anywhere by itself: the game is a static site with no server. ---- */
  // the key is written out in fbAll / fbPut: Settings is built (26b's ukInit) before this part's top-level lines run
  function fbAll() { try { const a = JSON.parse(localStorage.getItem('gstick-feedback-v1') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function fbPut(L) { try { localStorage.setItem('gstick-feedback-v1', JSON.stringify(L)); return true; } catch (e) { return false; } }
  function fbWhere() {
    try { if (G.round && G.hole) { const h = G.hole, c = (E.COURSES[h.course] || {}).name || ''; return (c ? c + ' · ' : '') + 'hole ' + holeNo(G.holeIdx); } } catch (e) { /* not in a round */ }
    return 'Menu';
  }
  function fbStamp(t) { const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function fbText(L) { return 'G$tick Golf feedback (' + L.length + (L.length === 1 ? ' note' : ' notes') + ')\n\n' + L.map((n) => fbStamp(n.t) + ' · ' + n.where + '\n' + n.text).join('\n\n'); }
  async function fbCopy(txt) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(txt); return true; } } catch (e) { /* fall back */ }
    try { const t = document.createElement('textarea'); t.value = txt; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); t.setSelectionRange(0, txt.length); const ok = document.execCommand('copy'); t.remove(); return ok; } catch (e) { return false; }
  }
  function fbSection() {
    const row = ukEl('button', 'ck-row'); row.type = 'button'; row.id = 'tFeedback';
    const L0 = ukEl('span', 'ck-lbl'); L0.appendChild(document.createTextNode('Feedback')); L0.appendChild(ukEl('small', null, 'Notes for Taylor. They stay on this phone until you share them'));
    const cnt = ukEl('span', 'ck-val'); cnt.id = 'fbCount'; row.appendChild(L0); row.appendChild(cnt); row.appendChild(ukEl('span', 'ck-chev'));
    const box = ukEl('div', 'ck-fb'); box.id = 'fbBox'; box.hidden = true;
    const ta = ukEl('textarea', 'ck-fb-ta'); ta.id = 'fbText'; ta.rows = 4; ta.maxLength = 2000; ta.placeholder = 'What did you notice? Something that felt off, or something you liked.';
    const save = ukEl('button', 'ck-btn primary', 'Save note'); save.type = 'button'; save.id = 'fbSave';
    const acts = ukEl('div', 'ck-fb-acts');
    const share = ukEl('button', 'ck-btn', 'Share'); share.type = 'button'; share.id = 'fbShare';
    const copy = ukEl('button', 'ck-btn', 'Copy'); copy.type = 'button'; copy.id = 'fbCopy';
    const del = ukEl('button', 'ck-btn', 'Delete'); del.type = 'button'; del.id = 'fbDel';
    acts.appendChild(share); acts.appendChild(copy); acts.appendChild(del);
    const list = ukEl('div', 'ck-fb-list'); list.id = 'fbList';
    box.appendChild(ta); box.appendChild(save); box.appendChild(acts); box.appendChild(list);
    const render = () => {
      const L = fbAll(); cnt.textContent = L.length ? String(L.length) : ''; acts.hidden = !L.length; list.textContent = '';
      for (const n of L.slice().reverse()) { const d = ukEl('div', 'ck-fb-n'); const s = ukEl('small'); s.textContent = fbStamp(n.t) + ' · ' + n.where; const p = ukEl('div'); p.textContent = n.text; d.appendChild(s); d.appendChild(p); list.appendChild(d); }
    };
    row.addEventListener('click', () => { Snd.play('tick'); box.hidden = !box.hidden; render(); if (!box.hidden) setTimeout(() => box.scrollIntoView({ block: 'nearest' }), 30); });
    save.addEventListener('click', () => {
      const text = ta.value.trim(); if (!text) { showToast('NOTHING TO SAVE', 'Type a note first', 1400); return; }
      const L = fbAll(); L.push({ t: Date.now(), where: fbWhere(), text });
      if (!fbPut(L)) { showToast('COULDN\u2019T SAVE', 'The phone\u2019s storage is full', 1800); return; }
      Snd.play('tick'); ta.value = ''; render(); showToast('NOTE SAVED', L.length + (L.length === 1 ? ' note' : ' notes') + ' · Share sends them to Taylor', 1600);
    });
    share.addEventListener('click', async () => {
      const L = fbAll(); if (!L.length) return; const txt = fbText(L);
      if (navigator.share) { try { await navigator.share({ title: 'G$tick Golf feedback', text: txt }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      showToast((await fbCopy(txt)) ? 'COPIED' : 'COULDN\u2019T COPY', 'Paste it in a text to Taylor', 1600);
    });
    copy.addEventListener('click', async () => { const L = fbAll(); if (!L.length) return; showToast((await fbCopy(fbText(L))) ? 'COPIED' : 'COULDN\u2019T COPY', 'Paste it in a text to Taylor', 1600); });
    del.addEventListener('click', () => { if (!fbAll().length) return; if (!window.confirm('Delete all your feedback notes from this phone?')) return; fbPut([]); render(); });
    render();
    return [row, box];
  }
