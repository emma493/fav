(async function() {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const usd = n => { const v = Math.abs(n); return '$' + v.toFixed(Math.round(v * 1000) % 10 ? 3 : 2); };
  const need = n => 100 + 125 * n;

  let currentUser = null;
  let userData = {};

  async function loadUser(uid) {
    const [uSnap, wSnap] = await Promise.all([
      window.fb.db.doc('users/' + uid).get(),
      window.fb.db.doc('wallets/' + uid).get()
    ]);
    userData = uSnap.exists() ? uSnap.data() : {};
    if (wSnap.exists()) userData.wallets = wSnap.data();
    else userData.wallets = { faucetpay: '', paypal: '', usdt: '' };
    FM.sync();
  }

  window.fb.auth.onAuthStateChanged(async (user) => {
    currentUser = user;
    if (user) {
      await loadUser(user.uid);
    } else {
      currentUser = null;
      userData = {};
    }
  });

  const day = (o = 0) => { const d = new Date(); d.setDate(d.getDate() + o); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const midnight = () => new Date().setHours(24, 0, 0, 0);
  const LAD = [.02, .03, .05, .07, .1, .15, .5];
  const reward = n => Math.round(LAD[(n - 1) % 7] * (1 + .25 * Math.floor((n - 1) / 7)) * 100) / 100;
  const miles = () => { const d = new Date(), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return { 7: .5, 14: .75, 21: 1, [Math.min(30, last)]: 2 }; };

  const FM = {};

  FM.profile = () => userData || {};
  FM.wallets = () => userData.wallets || { faucetpay: '', paypal: '', usdt: '' };
  FM.bal = () => userData.balance || 0;

  FM.sync = async () => {
    if (!currentUser) return;
    $$('[data-bal]').forEach(e => e.textContent = usd(FM.bal()));
    const t = $('#txs');
    if (t) {
      const q = window.fb.db.collection('proofs').where('uid', '==', currentUser.uid).orderBy('createdAt', 'desc').limit(t.dataset.n ? +t.dataset.n : 30);
      const snap = await q.get();
      t.innerHTML = snap.docs.map(tr => {
        const d = tr.data();
        return `<div class="li"><span class="ic ${d.amount < 0 ? 'out' : ''}"><i class="fas fa-${d.amount < 0 ? 'arrow-up' : 'plus'}"></i></span><div><b>${d.note}</b><small>${new Date(d.createdAt.seconds * 1000).toLocaleDateString()}</small></div><strong class="${d.amount < 0 ? 'neg' : 'pos'}">${d.amount < 0 ? '−' : '+'}${usd(d.amount)}</strong></div>`;
      }).join('');
    }
  };

  FM.add = async (amount, note) => {
    if (!currentUser) return;
    await window.fb.db.doc('users/' + currentUser.uid).update({ balance: FM.bal() + amount, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    await window.fb.db.collection('proofs').add({ uid: currentUser.uid, type: 'earn', amount: parseFloat(amount), note, provider: 'manual', status: 'done', createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    await loadUser(currentUser.uid);
    FM.sync();
  };

  FM.status = async () => {
    if (!currentUser) return null;
    const sSnap = await window.fb.db.doc('streaks/' + currentUser.uid).get();
    const s = sSnap.exists() ? sSnap.data() : { count: 0, lastDay: null, freezes: 0 };
    const lvl = FM.level();
    const pm = day().slice(0, 7);
    if (lvl >= 5 && (userData.pfm || '') !== pm) {
      s.freezes = Math.min(2, s.freezes + 1);
      await window.fb.db.doc('streaks/' + currentUser.uid).update({ ...s, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
      await window.fb.db.doc('users/' + currentUser.uid).update({ pfm: pm, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    }
    const gap = s.lastDay ? Math.round((Date.parse(day()) - Date.parse(s.lastDay)) / 864e5) - 1 : 0;
    if (gap > 0 && s.count) {
      if (gap <= s.freezes) { s.freezes -= gap; s.lastDay = day(-1); }
      else { s.count = 0; s.broke = true; }
      await window.fb.db.doc('streaks/' + currentUser.uid).update({ ...s, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    }
    const claimed = s.lastDay === day();
    const cSnap = await window.fb.db.doc('checkins/' + currentUser.uid).get();
    const checkins = cSnap.exists() ? (cSnap.data().list || []) : [];
    return { ...s, claimed, nextReward: reward(s.count + 1), checkins, resetsAt: midnight() };
  };

  FM.checkIn = async () => {
    if (!currentUser) return null;
    const s = await FM.status();
    if (s.claimed) return null;
    const count = s.count + 1;
    const m = miles()[new Date().getDate()] || 0;
    const r = +(reward(count) + m).toFixed(2);
    const c = [...s.checkins, day()];
    await window.fb.db.doc('streaks/' + currentUser.uid).update({ count, lastDay: day(), freezes: s.freezes, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    await window.fb.db.doc('checkins/' + currentUser.uid).set({ list: c, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    const eSnap = await window.fb.db.doc('earned/' + currentUser.uid).get();
    const earned = eSnap.exists() ? eSnap.data() : {};
    earned[day()] = r;
    await window.fb.db.doc('earned/' + currentUser.uid).set({ ...earned, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    await FM.add(r, 'Daily bonus');
    const xp = await FM.gainXp('checkin');
    return { reward: r, streak: count, nextReward: reward(count + 1), checkins: c, taskPaid: await FM.settleDaily(), xp };
  };

  FM.claimValue = () => {
    const base = .02;
    const lvl = FM.level();
    const level = Math.round(base * lvPct(lvl) / 100 * 1000) / 1000;
    const streak = Math.round(base * Math.min(.02 * ({ count: 0 }).count, .2) * 1000) / 1000;
    return { reward: Math.round((base + level + streak) * 1000) / 1000, breakdown: { base, level, streak } };
  };

  FM.claim = async (demo) => {
    if (!currentUser) return null;
    const fSnap = await window.fb.db.doc('claims/' + currentUser.uid).get();
    const fend = fSnap.exists() ? fSnap.data().fend : 0;
    if (!demo && fend > Date.now()) return null;
    const v = FM.claimValue();
    const nextClaimAt = Date.now() + 300000;
    await window.fb.db.doc('claims/' + currentUser.uid).set({ fend: nextClaimAt, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    await FM.add(v.reward, 'Faucet claim');
    const cSnap = await window.fb.db.doc('claims/' + currentUser.uid).get();
    const claims = cSnap.exists() ? (cSnap.data().list || []) : [];
    claims.unshift({ r: v.reward, t: Date.now() });
    claims = claims.slice(0, 5);
    await window.fb.db.doc('claims/' + currentUser.uid).set({ list: claims, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    const taskPaid = await FM.track('claims');
    const dSnap = await window.fb.db.doc('daily/' + currentUser.uid).get();
    const claimsToday = dSnap.exists() ? (dSnap.data().claims || 0) : 0;
    const comboReached = { 10: .05, 20: .15, 30: .3 }[claimsToday] || 0;
    if (comboReached) await FM.add(comboReached, 'Claim combo · ' + claimsToday);
    const h = new Date().getHours();
    FM.stat('claims');
    if (h < 5) FM.stat('night'); else if (h < 8) FM.stat('early');
    if (comboReached) FM.stat('combos');
    const xp = await FM.gainXp('claim');
    return { ...v, nextClaimAt, claimsToday, comboReached, taskPaid, xp };
  };

  FM.track = async (id) => {
    if (!currentUser) return 0;
    const dSnap = await window.fb.db.doc('daily/' + currentUser.uid).get();
    const d = dSnap.exists() ? dSnap.data() : { date: day(), claims: 0, surveys: 0, links: 0, done: [], chest: false };
    d[id] = (d[id] || 0) + 1;
    await window.fb.db.doc('daily/' + currentUser.uid).set({ ...d, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    if (id === 'surveys') { FM.stat('surveys'); await FM.gainXp('survey'); }
    return FM.settleDaily();
  };

  FM.settleDaily = async () => {
    if (!currentUser) return 0;
    const tasks = (await FM.dailyTasks()).tasks;
    let paid = 0;
    const dSnap = await window.fb.db.doc('daily/' + currentUser.uid).get();
    const d = dSnap.exists() ? dSnap.data() : { date: day(), claims: 0, surveys: 0, links: 0, done: [], chest: false };
    for (const x of tasks) {
      if (x.done && !d.done.includes(x.id)) {
        d.done.push(x.id);
        await FM.add(x.reward, 'Daily task · ' + x.title);
        paid += x.reward;
      }
    }
    await window.fb.db.doc('daily/' + currentUser.uid).set({ ...d, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    return paid;
  };

  FM.dailyTasks = async () => {
    if (!currentUser) return { tasks: [], count: 0, chestReady: false, chestOpened: false, resetsAt: midnight() };
    const s = await FM.status();
    const dSnap = await window.fb.db.doc('daily/' + currentUser.uid).get();
    const d = dSnap.exists() ? dSnap.data() : { date: day(), claims: 0, surveys: 0, links: 0, done: [], chest: false };
    const TASKS = [['claims', 'Claim the faucet 5 times', 5, 'bolt', 'earn.html#faucet'], ['surveys', 'Complete 1 survey', 1, 'poll', 'earn.html#surveys'], ['links', 'Visit 3 shortlinks', 3, 'link', 'earn.html#shortlinks'], ['checkin', 'Check in today', 1, 'calendar-check', 'daily.html']];
    const tasks = TASKS.map(([id, title, goal, icon, url]) => {
      const progress = id === 'checkin' ? +s.claimed : Math.min(d[id] || 0, goal);
      return { id, title, goal, icon, url, progress, reward: .05, done: progress >= goal };
    });
    return { tasks, count: tasks.filter(t => t.done).length, chestReady: tasks.every(t => t.done) && !d.chest, chestOpened: d.chest, resetsAt: midnight() };
  };

  FM.openChest = async () => {
    if (!currentUser) return null;
    const dt = await FM.dailyTasks();
    if (!dt.chestReady) return null;
    const dSnap = await window.fb.db.doc('daily/' + currentUser.uid).get();
    const d = dSnap.exists() ? dSnap.data() : { date: day(), claims: 0, surveys: 0, links: 0, done: [], chest: false };
    d.chest = true;
    await window.fb.db.doc('daily/' + currentUser.uid).set({ ...d, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    await FM.add(.25, 'Daily chest');
    await FM.addSpin(1);
    const sp = await FM.getSpins();
    return { reward: .25, spinsLeft: sp.free + sp.extra };
  };

  FM.level = () => {
    const xp = userData.xp || 0;
    let l = 1;
    const LVMAX = 20;
    const need = n => 100 + 125 * n;
    let cum = 0;
    for (let i = 1; i < LVMAX; i++) { cum += need(i); if (xp < cum) break; l = i + 1; }
    return Math.min(l, LVMAX);
  };

  FM.prefs = async () => {
    if (!currentUser) return { sound: true, tabTimer: true, reduceMotion: false, compact: false };
    const sSnap = await window.fb.db.doc('settings/' + currentUser.uid).get();
    return sSnap.exists() ? sSnap.data() : { sound: true, tabTimer: true, reduceMotion: false, compact: false };
  };

  FM.applyPrefs = async () => {
    const p = await FM.prefs();
    document.body.classList.toggle('rm', !!p.reduceMotion);
    document.body.classList.toggle('compact', !!p.compact);
  };

  FM.gainXp = async (src) => {
    if (!currentUser) return { gained: 0, xp: 0, level: 1, leveledUp: false, perk: null };
    const XPS = { claim: 5, survey: 20, offer: 50, checkin: 30, referral: 100 };
    const gained = XPS[src] || 0;
    const before = FM.level();
    const xp = (userData.xp || 0) + gained;
    await window.fb.db.doc('users/' + currentUser.uid).update({ xp, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    await loadUser(currentUser.uid);
    const level = FM.level();
    const up = level > before;
    const perks = [];
    const PERKS = { 2: { t: '+5% faucet reward', pct: 5 }, 5: { t: 'Extra streak freeze each month' }, 8: { t: '+10% faucet reward and a daily lucky box', pct: 10 }, 12: { t: 'Lower withdrawal minimum' }, 20: { t: 'Top tier badge and +25% faucet reward', pct: 25 } };
    for (let i = before + 1; i <= level; i++) if (PERKS[i]) perks.push(PERKS[i].t);
    if (up) {
      await FM.addSpin(level - before);
      FM.levelUp(level, perks, level - before);
    }
    return { gained, xp, level, leveledUp: up, perk: perks.join(' · ') || null };
  };

  FM.stat = async (k, n = 1) => {
    if (!currentUser) return;
    const sSnap = await window.fb.db.doc('stats/' + currentUser.uid).get();
    const s = sSnap.exists() ? sSnap.data() : {};
    s[k] = (s[k] || 0) + n;
    await window.fb.db.doc('stats/' + currentUser.uid).set({ ...s, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
  };

  FM.badges = async () => {
    if (!currentUser) return [];
    const bSnap = await window.fb.db.doc('badges/' + currentUser.uid).get();
    const got = bSnap.exists() ? (bSnap.data().earned || []) : [];
    const dt = bSnap.exists() ? bSnap.data().dates || {} : {};
    const BD = [
      { id: 'first-claim', name: 'First claim', icon: 'bolt', req: 'Claim the faucet once', goal: 1, rw: .02, get: s => s.claims },
      { id: 'claims100', name: '100 claims', icon: 'tachometer-alt', req: 'Claim 100 times', goal: 100, rw: .25, get: s => s.claims },
      { id: 'streak10', name: '10-day streak', icon: 'fire', req: 'Reach a 10-day streak', goal: 10, rw: .25, get: async () => { const s = await window.fb.db.doc('streaks/' + currentUser.uid).get(); return s.exists() ? s.data().count || 0 : 0; } },
      { id: 'first-withdrawal', name: 'First withdrawal', icon: 'wallet', req: 'Make your first withdrawal', goal: 1, rw: .1, get: s => s.withdrawals },
      { id: 'first-referral', name: 'First referral', icon: 'user-plus', req: 'Invite a friend who joins', goal: 1, rw: .25, get: s => s.referrals },
      { id: 'referrals5', name: '5 referrals', icon: 'users', req: 'Invite 5 friends who join', goal: 5, rw: .5, get: s => s.referrals },
      { id: 'survey-starter', name: 'Survey starter', icon: 'poll', req: 'Complete your first survey', goal: 1, rw: .1, get: s => s.surveys },
      { id: 'offer-hunter', name: 'Offer hunter', icon: 'bullseye', req: 'Complete 5 offers', goal: 5, rw: .5, get: s => s.offers },
      { id: 'night-owl', name: 'Night owl', icon: 'moon', req: 'Claim the faucet between 00:00 and 05:00', goal: 1, rw: .1, get: s => s.night },
      { id: 'early-bird', name: 'Early bird', icon: 'sun', req: 'Claim the faucet between 05:00 and 08:00', goal: 1, rw: .1, get: s => s.early },
      { id: 'big-saver', name: 'Big saver', icon: 'piggy-bank', req: 'Hold a balance of $25', goal: 25, rw: .5, money: 1, get: () => FM.bal() },
      { id: 'contest-winner', name: 'Contest winner', icon: 'trophy', req: 'Win a contest', goal: 1, rw: 1, get: s => s.contests },
      { id: 'combo-master', name: 'Combo master', icon: 'magic', req: 'Reach a claim combo bonus', goal: 1, rw: .15, get: s => s.combos },
      { id: 'regular', name: 'Regular', icon: 'calendar-check', req: 'Check in on 7 different days', goal: 7, rw: .2, get: async () => { const c = await window.fb.db.doc('checkins/' + currentUser.uid).get(); return c.exists() ? (c.data().list || []).length : 0; } },
      { id: 'level5', name: 'Level 5', icon: 'star', req: 'Reach level 5', goal: 5, rw: .25, get: () => FM.level() },
      { id: 'level10', name: 'Level 10', icon: 'gem', req: 'Reach level 10', goal: 10, rw: .5, get: () => FM.level() }
    ];
    return BD.map(b => ({ id: b.id, name: b.name, icon: b.icon, req: b.req, goal: b.goal, reward: b.rw, money: !!b.money, progress: Math.min(b.get(userData), b.goal), done: got.includes(b.id), date: dt[b.id] || null }));
  };

  FM.addSpin = async (n = 1) => {
    if (!currentUser) return;
    const sSnap = await window.fb.db.doc('spins/' + currentUser.uid).get();
    const s = sSnap.exists() ? sSnap.data() : { free: 1, extra: 0, lastReset: null };
    if (s.lastReset !== day()) { s.free = 1; s.lastReset = day(); }
    s.extra += n;
    await window.fb.db.doc('spins/' + currentUser.uid).set({ ...s, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
  };

  FM.getSpins = async () => {
    if (!currentUser) return { free: 1, extra: 0 };
    const sSnap = await window.fb.db.doc('spins/' + currentUser.uid).get();
    return sSnap.exists() ? sSnap.data() : { free: 1, extra: 0 };
  };

  FM.games = async () => {
    if (!currentUser) return { boxes: [], spinsLeft: 0, scratchLeft: 3, scratchActive: null, lucky: { unlocked: false, played: false }, resetsAt: midnight() };
    const n = Date.now();
    const bSnap = await window.fb.db.doc('boxes/' + currentUser.uid).get();
    const b = bSnap.exists() ? bSnap.data() : {};
    const sp = await FM.getSpins();
    const scSnap = await window.fb.db.doc('scratch/' + currentUser.uid).get();
    const sc = scSnap.exists() ? scSnap.data() : {};
    const lkSnap = await window.fb.db.doc('lucky/' + currentUser.uid).get();
    const lk = lkSnap.exists() ? lkSnap.data() : {};
    const BOX = { hourly: { name: 'Hourly box', cd: 36e5, min: .01, max: .03, icon: 'gift' }, six: { name: '6-hour box', cd: 216e5, min: .05, max: .12, icon: 'box-open' }, daily: { name: 'Daily box', cd: 864e5, min: .15, max: .4, icon: 'archive' } };
    return {
      boxes: Object.keys(BOX).map(id => ({ id, ...BOX[id], readyAt: b[id] || 0, ready: (b[id] || 0) <= n })),
      spinsLeft: sp.free + sp.extra,
      scratchLeft: 3 - (sc.date === day() ? sc.used || 0 : 0),
      scratchActive: null,
      lucky: { unlocked: FM.level() >= 8, played: lk.date === day() },
      resetsAt: midnight()
    };
  };

  FM.openBox = async (id) => {
    if (!currentUser) return null;
    const BOX = { hourly: { name: 'Hourly box', cd: 36e5, min: .01, max: .03 }, six: { name: '6-hour box', cd: 216e5, min: .05, max: .12 }, daily: { name: 'Daily box', cd: 864e5, min: .15, max: .4 } };
    const c = BOX[id];
    if (!c) return null;
    const bSnap = await window.fb.db.doc('boxes/' + currentUser.uid).get();
    const b = bSnap.exists() ? bSnap.data() : {};
    if ((b[id] || 0) > Date.now()) return null;
    const prize = Math.round((c.min + Math.random() * (c.max - c.min)) * 1000) / 1000;
    const nextAvailableAt = Date.now() + c.cd;
    b[id] = nextAvailableAt;
    await window.fb.db.doc('boxes/' + currentUser.uid).set({ ...b, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    await FM.add(prize, c.name);
    return { game: id, prize, nextAvailableAt };
  };

  FM.spin = async () => {
    if (!currentUser) return null;
    const sp = await FM.getSpins();
    if (sp.free + sp.extra < 1) return null;
    if (sp.free) sp.free--; else sp.extra--;
    await window.fb.db.doc('spins/' + currentUser.uid).set({ ...sp, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    const WHEEL = [[.05, 12], [.01, 30], [.25, 5], [.02, 24], [1, .5], [.03, 18], [.5, 2.5], [.1, 8]];
    let r = Math.random() * WHEEL.reduce((t, x) => t + x[1], 0);
    let index = WHEEL.length - 1;
    for (let i = 0; i < WHEEL.length; i++) { if ((r -= WHEEL[i][1]) < 0) { index = i; break; } }
    const prize = WHEEL[index][0];
    await FM.add(prize, 'Spin wheel');
    return { game: 'spin', prize, index, spinsLeft: sp.free + sp.extra, nextAvailableAt: sp.free + sp.extra ? 0 : midnight() };
  };

  FM.saveProfile = async (name) => {
    if (!currentUser) return { ok: false, error: 'Not logged in' };
    name = String(name || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 24) return { ok: false, error: 'Display name must be 2 to 24 characters.' };    await window.fb.db.doc('users/' + currentUser.uid).update({ name, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    await loadUser(currentUser.uid);
    return { ok: true, profile: FM.profile() };
  };

  FM.saveWallets = async (w) => {
    if (!currentUser) return { ok: false, error: 'Not logged in' };
    const out = {};
    for (const k in w) {
      const v = String(w[k] || '').trim();
      if (v) out[k] = v;
    }
    await window.fb.db.doc('wallets/' + currentUser.uid).set({ ...out, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    await loadUser(currentUser.uid);
    return { ok: true, wallets: FM.wallets() };
  };

  FM.changePassword = async (cur, next, again) => {
    if (!currentUser) return { ok: false, error: 'Not logged in' };
    if (!cur) return { ok: false, error: 'Enter your current password.', field: 'pw0' };
    if (next.length < 8) return { ok: false, error: 'New password must be at least 8 characters.', field: 'pw1' };
    if (next === cur) return { ok: false, error: 'New password must be at least 8 characters.', field: 'pw1' };
    if (next !== again) return { ok: false, error: 'The new passwords do not match.', field: 'pw2' };
    await currentUser.updatePassword(next);
    return { ok: true, changedAt: Date.now() };
  };

  FM.sessions = async () => {
    if (!currentUser) return [];
    const sSnap = await window.fb.db.doc('sessions/' + currentUser.uid).get();
    const s = sSnap.exists() ? sSnap.data() : [];
    return [{ id: 'cur', device: navigator.userAgent, place: 'This device', lastActive: Date.now(), current: true }, ...s.map(x => ({ id: x.id, device: x.device, place: x.place, lastActive: x.t, current: false }))];
  };

  FM.logoutAll = async () => {
    if (!currentUser) return { ok: false };
    await window.fb.db.doc('sessions/' + currentUser.uid).set({ sessions: [], updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    return { ok: true };
  };

  FM.toast = (m, k) => {
    const t = $('.toast');
    if (!t) return;
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(FM._t);
    FM._t = setTimeout(() => { t.classList.remove('on'); }, m.length > 38 ? 2800 : 2200);
  };

  window.FM = FM;

  // Page logic
  const pg = document.body.dataset.page;
  const NAV = [['dashboard', 'Dashboard', 'house'], ['earn', 'Earn', 'tasks'], ['invite', 'Invite', 'users'], ['cashout', 'Cashout', 'wallet'], ['more', 'More', 'ellipsis-h']];
  const MENU = [['Main'], ['dashboard.html', 'Dashboard', 'house'], ['earn.html', 'Earn', 'tasks'], ['daily.html', 'Daily bonus', 'fire'], ['games.html', 'Games', 'gamepad'], ['earn.html#faucet', 'Free faucet', 'bolt'], ['invite.html', 'Invite friends', 'users'], ['cashout.html', 'Cashout', 'wallet'], ['Progress'], ['levels.html', 'Levels and badges', 'medal'], ['leaderboard.html', 'Leaderboard', 'trophy'], ['contests.html', 'Contests', 'flag-checkered'], ['Community'], ['proofs.html', 'Payout proofs', 'receipt'], ['help.html', 'Help and support', 'life-ring'], ['Account'], ['settings.html', 'Settings', 'cog'], ['index.html', 'Log out', 'sign-out-alt']];

  document.body.insertAdjacentHTML('afterbegin', `<header class="top"><a href="dashboard.html" class="brand">FavMoney</a><div class="tr"><div class="pill"><b data-bal></b> USD</div><a class="lvchip" href="levels.html" aria-label="Your level">Lv&nbsp;<span data-lv></span></a><a href="index.html" class="ico" aria-label="Log out"><i class="fas fa-sign-out-alt"></i></a></div></header>
<div class="scrim"></div>
<aside class="drawer" aria-label="Menu"><div class="who"><div class="av" data-av></div><div><h4 data-name></h4><small>Level <span data-lv></span> · ID ${currentUser ? currentUser.uid.slice(-6) : '------'}</small></div><button class="ico x" aria-label="Close menu"><i class="fas fa-times"></i></button></div>${MENU.map(m => m.length == 1 ? `<h5>${m[0]}</h5>` : `<a class="dl${m[0] == pg + '.html' ? ' on' : ''}" href="${m[0]}"><i class="fas fa-${m[2]}"></i>${m[1]}${m[0] == 'levels.html' ? '<span class="nd" role="img" aria-label="New badge"></span>' : ''}</a>`).join('')}</aside>
<nav class="bot" aria-label="Bottom navigation">${NAV.map(n => {
    if (n[0] === 'more') {
      return `<a href="#" class="ni${pg == 'more' ? ' on' : ''}" id="more-link"><span class="ic"><i class="fas fa-${n[2]}"></i></span>${n[1]}</a>`;
    }
    return `<a href="${n[0]}.html" class="ni${n[0] == pg ? ' on' : ''}"><span class="ic"><i class="fas fa-${n[2]}"></i></span>${n[1]}</a>`;
  }).join('')}<div class="toast" role="status"></div>`);

  const D = $('.drawer'), Sc = $('.scrim'), op = v => { D.classList.toggle('open', v); Sc.classList.toggle('open', v); };
  $('#more-link').onclick = e => { e.preventDefault(); op(true); };
  Sc.onclick = $('.x').onclick = () => op(false);
  D.onclick = e => e.target.closest('a') && op(false);

  // Page-specific logic
  if (pg === 'daily') {
    let shown = day();
    const claim = async () => { const r = await FM.checkIn(); if (r) { FM.toast('Claimed +' + usd(r.reward) + ' · +' + r.xp.gained + ' XP'); draw(); } };
    const cal = async (s) => {
      const n = new Date(), y = n.getFullYear(), mo = n.getMonth(), len = new Date(y, mo + 1, 0).getDate(), pre = (new Date(y, mo, 1).getDay() + 6) % 7, e = (await window.fb.db.doc('earned/' + currentUser.uid).get()).exists() ? (await window.fb.db.doc('earned/' + currentUser.uid).get()).data() : {}, M = miles();
      let h = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<small>${x}</small>`).join('') + '<span></span>'.repeat(pre);
      let hit = 0;
      for (let i = 1; i <= len; i++) {
        const k = day(i - n.getDate()), ok = s.checkins.includes(k), past = i < n.getDate(), now = i == n.getDate(); hit += ok;
        const tip = ok ? 'Earned ' + usd(e[k] || 0) : past ? 'Missed' : now ? 'Tap to claim' : M[i] ? 'Milestone +' + usd(M[i]) : 'Not yet';
        h += `<button class="d${ok ? ' ok' : past ? ' miss' : ''}${now ? ' now' : ''}${M[i] ? ' gift' : ''}" data-tip="${tip}" aria-label="Day ${i}: ${tip}"><span>${i}</span>${ok ? '<i class="fas fa-check"></i>' : M[i] ? '<i class="fas fa-gift"></i><em>' + usd(M[i]) + '</em>' : ''}</button>`;
      }
      $('#month').textContent = n.toLocaleString('en', { month: 'long' });
      $('#hits').textContent = hit ? hit + ' of ' + len + ' days' : 'No check-ins yet. Claim today’s bonus to start.';
      $('#cal').innerHTML = h;
    };
    const draw = async () => {
      const s = await FM.status();
      const t = await FM.dailyTasks();
      $('#days').textContent = s.count ? 'Day ' + s.count + ' streak' : 'No streak yet';
      $('#shield').textContent = s.freezes;
      $('#next').textContent = s.broke ? 'Streak reset. Start a new one today.' : (s.claimed ? 'Tomorrow: ' : 'Today: ') + usd(s.nextReward);
      await cal(s);
      $('#tasks').innerHTML = [...t.tasks].sort((a, b) => a.done - b.done).map(x => `<div class="li${x.done ? ' fin' : ''}"><span class="ic${x.done ? ' out' : ''}"><i class="fas fa-${x.done ? 'check' : x.icon}"></i></span><div><b>${x.title}</b><div class="bar"><i style="width:${x.progress / x.goal * 100}%"></i></div><small>${x.progress}/${x.goal} · <span class="pos">+${usd(x.reward)}</span></small></div>${x.done ? '' : x.id == 'checkin' ? '<button class="btn sm" data-in>Claim</button>' : `<a class="btn sm" href="${x.url}">Go</a>`}</div>`).join('');
      const c = $('#chest');
      c.disabled = !t.chestReady;
      c.innerHTML = t.chestOpened ? '<i class="fas fa-check"></i>Chest opened +$0.25' : t.chestReady ? '<i class="fas fa-box-open"></i>Open chest +$0.25' : `<i class="fas fa-lock"></i>Finish all 4 for +$0.25 (${4 - t.count} left)`;
    };
    const tick = async () => { if (day() != shown) { shown = day(); return draw(); } const b = $('#checkin'), s = await FM.status(); b.disabled = s.claimed; b.textContent = s.claimed ? 'Come back in ' + left() : 'Claim today’s bonus'; $('#reset').textContent = 'Resets in ' + left(); };
    $('#checkin').onclick = claim;
    $('#tasks').onclick = e => e.target.closest('[data-in]') && claim();
    $('#chest').onclick = async () => { const r = await FM.openChest(); if (r) { FM.toast('Chest opened +' + usd(r.reward) + ' · +1 free spin'); draw(); } };
    $('#cal').onclick = e => { const b = e.target.closest('.d'); if (!b) return; if (b.classList.contains('now') && !b.classList.contains('ok')) return claim(); $$('.d.tip').forEach(x => x != b && x.classList.remove('tip')); b.classList.toggle('tip'); };
    draw();
    setInterval(tick, 1000);
  }

  if (pg === 'dashboard') {
    const draw = async () => {
      const s = await FM.status();
      const t = await FM.dailyTasks();
      $('#dstreak').textContent = s.count ? 'Day ' + s.count + ' streak' : 'Start a streak today';
      $('#dtasks').textContent = t.count + ' of 4 tasks done';
      const lp = FM.level();
      const bd = await FM.badges();
      const gm = await FM.games();
      const rb = gm.boxes.filter(x => x.ready).length;
      $('#dgames').textContent = rb + (rb == 1 ? ' box' : ' boxes') + ' ready · ' + gm.spinsLeft + (gm.spinsLeft == 1 ? ' free spin' : ' free spins');
      $('#dlv').textContent = 'Level ' + lp;
      $('#dxp').textContent = lp >= 20 ? 'Max level reached' : userData.xp + ' / ' + need(lp + 1) + ' XP to level ' + lp.next;
      $('#dxbar').style.width = lp >= 20 ? '100%' : ((userData.xp - cum(lp)) / need(lp + 1) * 100) + '%';
      $('#dbd').textContent = bd.filter(x => x.done).length + ' of ' + bd.length + ' badges unlocked';
      $('#dbar').style.width = t.count * 25 + '%';
      $('#dgo').textContent = s.claimed ? 'View daily bonus' : 'Claim ' + usd(s.nextReward);
      $('#chart').innerHTML = [['Fri', .55], ['Sat', .8], ['Sun', .45], ['Mon', 1], ['Tue', .65], ['Wed', .9], ['Thu', .7]].map(x => `<div><i data-h="${x[1] * 100}"></i><small>${x[0]}</small></div>`).join('');
      setTimeout(() => { $$('#chart i').forEach(i => i.style.height = i.dataset.h + '%'); $('#goal').style.width = '62%'; }, 100);
    };
    draw();
  }

  if (pg === 'earn') {
    const done = new Set((await window.fb.db.doc('earned/' + currentUser.uid).get()).exists() ? (await window.fb.db.doc('earned/' + currentUser.uid).get()).data().done || [] : []);
    let f = 'All';
    const OF = [['Merge Dragons', 'Reach level 20', 3.4, 'Games', 'fa-dragon'], ['Pollfish', 'Opinion survey · 8 min', .85, 'Surveys', 'fa-poll'], ['Coin Master', 'Reach village 5', 2.2, 'Games', 'fa-gamepad'], ['Trivia Quest', 'Quick survey · 3 min', .4, 'Surveys', 'fa-question'], ['Shortlink pack', 'Visit 5 links', .12, 'Shortlinks', 'fa-link'], ['Cash App', 'Sign up and verify', 5, 'Offers', 'fa-mobile-alt'], ['Wild Bingo', 'Play for 15 minutes', 1.1, 'Games', 'fa-dice'], ['Daily poll', 'Answer 1 question', .05, 'Surveys', 'fa-vote-yea']];
    const draw = () => $('#offers').innerHTML = OF.map((o, i) => [o, i]).filter(([o]) => f == 'All' || o[3] == f).map(([o, i]) => `<div class="li"><span class="ic"><i class="fas ${o[4]}"></i></span><div><b>${o[0]}</b><small>${o[1]} · <span class="pos">+$${o[2].toFixed(2)}</span></small></div><button class="btn sm" data-i="${i}" ${done.has(i) ? 'disabled' : ''}>${done.has(i) ? 'Done' : 'Start'}</button></div>`).join('');
    $('#chips').innerHTML = ['All', 'Games', 'Surveys', 'Offers', 'Shortlinks'].map(c => `<button class="chip${c == 'All' ? ' on' : ''}">${c}</button>`).join('');
    $('#chips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; $$('.chip').forEach(x => x.classList.remove('on')); b.classList.add('on'); f = b.textContent; draw(); };
    const go = async (i) => {
      if (done.has(i)) return;
      const r = OF[i][2];
      done.add(i);
      await FM.add(r, OF[i][0]);
      const c = OF[i][3], k = { Surveys: 'surveys', Shortlinks: 'links' }[c], pay = k ? await FM.track(k) : 0, xg = k == 'surveys' ? 20 : (c == 'Games' || c == 'Offers') ? (FM.stat('offers'), (await FM.gainXp('offer')).gained) : 0;
      FM.toast('Completed +' + usd(r) + (pay ? ' · Task done +' + usd(pay) : '') + (xg ? ' · +' + xg + ' XP' : ''));
      info();
      draw();
    };
    FM.startOffer = go;
    FM.redraw = () => draw();
    $('#offers').onclick = e => { const b = e.target.closest('button[data-i]'); b && go(+b.dataset.i); };
    draw();
    const btn = $('#claim'), num = $('#cnum'), ring = $('.ring'), bar = $('#combo');
    const tick = async () => {
      const fSnap = await window.fb.db.doc('claims/' + currentUser.uid).get();
      const r = fSnap.exists() ? Math.max(0, Math.ceil((fSnap.data().fend - Date.now()) / 1e3)) : 0;
      num.textContent = r ? clock(r) : 'Ready';
      ring.style.setProperty('--p', r ? (1 - r / 5) * 100 : 100);
      btn.disabled = !!r;
      btn.classList.toggle('ready', !r);
      btn.innerHTML = '<i class="fas fa-bolt"></i>' + (r ? 'Ready in ' + clock(r) : 'Claim now');
    };
    const info = async () => {
      const v = FM.claimValue(), b = v.breakdown, f = n => '$' + n.toFixed(3), n = (await window.fb.db.doc('daily/' + currentUser.uid).get()).exists() ? (await window.fb.db.doc('daily/' + currentUser.uid).get()).data().claims || 0 : 0;
      const next = Object.keys({ 10: .05, 20: .15, 30: .3 }).find(t => t > n);
      $('#value').textContent = `${f(b.base)} base + ${f(b.level)} level bonus + ${f(b.streak)} streak bonus = ${f(v.reward)}`;
      $('#fill').style.width = Math.min(n / 30, 1) * 100 + '%';
      $$('#combo b').forEach(m => m.classList.toggle('hit', n >= +m.textContent));
      $('#ctext').textContent = n + (n == 1 ? ' claim' : ' claims') + ' today. ' + (next ? (next - n) + ' more for +' + usd({ 10: .05, 20: .15, 30: .3 }[next]) + '.' : 'All combo bonuses earned.');
      const hSnap = await window.fb.db.doc('claims/' + currentUser.uid).get();
      const h = hSnap.exists() ? hSnap.data().list || [] : [];
      $('#last').innerHTML = h.length ? h.map(c => `<div class="li"><span class="ic"><i class="fas fa-bolt"></i></span><div><b>Faucet claim</b><small>${new Date(c.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div><strong class="pos">+$${c.r.toFixed(2)}</strong></div>`).join('') : '<small>No claims yet. Claim now to start your history.</small>';
    };
    const countUp = (v) => {
      const el = $('#won'), still = matchMedia('(prefers-reduced-motion:reduce)').matches, t0 = performance.now();
      const step = (t) => { const k = still ? 1 : Math.max(0, Math.min((t - t0) / 700, 1)); el.textContent = '+$' + (v * k).toFixed(3); if (k < 1) requestAnimationFrame(step); };
      step(t0);
    };
    btn.onclick = async () => { const c = await FM.claim(false); if (!c) return; countUp(c.reward); FM.toast((c.comboReached ? 'Combo reached! +' + usd(c.comboReached) : 'Claimed +' + usd(c.reward)) + ' · +' + c.xp.gained + ' XP'); if (c.comboReached) { bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash'); } info(); tick(); };
    $('#demo').onclick = e => { const b = e.target.closest('button[data-t]'); if (!b) return; const t = b.dataset.t; if (t == 'claims') { FM.claim(true); return; } if (t == 'offer' || t == 'referral') { FM.gainXp(t).then(x => FM.toast('Mock ' + t + ' counted · +' + x.gained + ' XP')); return; } FM.track(t).then(p => FM.toast('Mock action counted' + (p ? ' · Task done +' + usd(p) : '') + (t == 'surveys' ? ' · +20 XP' : ''))); info(); };
    info();
    tick();
    setInterval(tick, 1000);
  }

  if (pg === 'settings') {
    const p = await FM.prefs();
    $$('[data-pref]').forEach(i => { i.checked = p[i.dataset.pref]; i.onchange = async () => { await window.fb.db.doc('settings/' + currentUser.uid).update({ [i.dataset.pref]: i.checked, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); FM.applyPrefs(); FM.toast('Saved'); }; });
  }

  if (pg === 'invite') {
    const L = 'https://favmoney.site/?ref=' + currentUser.uid, m = 'Earn money online with FavMoney. Join free: ', e = encodeURIComponent;
    $('#ref').value = L;
    $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(L) } catch (x) { $('#ref').select(); document.execCommand('copy') } FM.toast('Link copied'); };
    $('#share').innerHTML = [['WhatsApp', 'fab fa-whatsapp', 'https://wa.me/?text=' + e(m + L)], ['Telegram', 'fab fa-telegram-plane', 'https://t.me/share/url?url=' + e(L) + '&text=' + e(m)], ['X', 'fab fa-twitter', 'https://twitter.com/intent/tweet?text=' + e(m + L)], ['Facebook', 'fab fa-facebook-f', 'https://www.facebook.com/sharer/sharer.php?u=' + e(L)]].map(s => `<a class="btn ghost" target="_blank" rel="noopener" href="${s[2]}"><i class="${s[1]}"></i>${s[0]}</a>`).join('');
    $('#refs').innerHTML = [['Kwame A.', 'Active today', 4.2], ['Ama S.', 'Active yesterday', 1.9], ['Yaw B.', 'Idle for 12 days', .3], ['Efua O.', 'Active today', 2.7]].map(r => `<div class="li"><span class="ic">${r[0][0]}</span><div><b>${r[0]}</b><small>${r[1]}</small></div><strong class="pos">+${usd(r[2])}</strong></div>`).join('');
  }

  if (pg === 'cashout') {
    const M = [['FaucetPay (BTC)', 'fas fa-bolt', 1, 'Wallet address', 'Instant'], ['PayPal', 'fab fa-paypal', 5, 'PayPal email', '1–2 days'], ['USDT (TRC20)', 'fas fa-coins', 10, 'TRC20 address', 'Within 24h']];
    let m = 0;
    $('#meth').innerHTML = M.map((x, i) => `<button type="button" class="mc" data-i="${i}"><i class="${x[1]}"></i><b>${x[0]}</b><small>Min ${usd(x[2])} · ${x[4]}</small></button>`).join('');
    const WK = ['faucetpay', 'paypal', 'usdt'];
    const pick = (i) => { m = i; $$('.mc').forEach((b, j) => b.classList.toggle('on', j == i)); $('#alb').textContent = M[i][3]; $('#addr').value = (FM.wallets()[WK[i]] || ''); };
    $('#meth').onclick = e => { const b = e.target.closest('.mc'); b && pick(+b.dataset.i); };
    $('#max').onclick = () => $('#amt').value = (Math.floor(FM.bal() * 100 + 1e-6) / 100).toFixed(2);
    const hist = async () => {
      const q = window.fb.db.collection('proofs').where('uid', '==', currentUser.uid).where('type', '==', 'withdrawal').orderBy('createdAt', 'desc');
      const snap = await q.get();
      const h = snap.docs.map(d => d.data());
      $('#hist').innerHTML = h.length ? h.map(t => `<div class="li"><span class="ic out"><i class="fas fa-arrow-up"></i></span><div><b>${t.note}</b><small>${new Date(t.createdAt.seconds * 1000).toLocaleDateString()}</small></div><div class="r"><strong>${usd(t.amount)}</strong><span class="st ${t.status == 'paid' ? 'ok' : 'wait'}">${t.status == 'paid' ? 'Paid' : 'Pending'}</span></div></div>`).join('') : '<small>No withdrawals yet.</small>';
    };
    $('#cf').onsubmit = async (e) => {
      e.preventDefault();
      const a = +$('#amt').value, ad = $('#addr').value.trim(), er = $('#err');
      er.textContent = !ad ? 'Enter your ' + M[m][3].toLowerCase() + '.' : !(a >= M[m][2]) ? 'Minimum for ' + M[m][0] + ' is ' + usd(M[m][2]) + '.' : a > FM.bal() ? 'You only have ' + usd(FM.bal()) + ' available.' : '';
      if (er.textContent) return;
      await FM.add(-a, 'Withdrawal · ' + M[m][0]);
      await FM.stat('withdrawals');
      FM.toast('Withdrawal requested');
      e.target.reset();
      pick(m);
      hist();
    };
    pick(0);
    hist();
  }

  if (pg === 'settings') {
    $('#pf').onsubmit = async (e) => {
      e.preventDefault();
      $('#perr').textContent = '';
      const r = await FM.saveProfile($('#pname').value);
      if (!r.ok) return $('#perr').textContent = r.error;
      $('#pname').value = r.profile.name;
      FM.toast('Profile saved');
    };
    $('#wf').onsubmit = async (e) => {
      e.preventDefault();
      $('#werr').textContent = '';
      const r = await FM.saveWallets({ faucetpay: $('#w-faucetpay').value, paypal: $('#w-paypal').value, usdt: $('#w-usdt').value });
      if (!r.ok) return $('#werr').textContent = r.error;
      for (const k in r.wallets) $('#w-' + k).value = r.wallets[k];
      FM.toast('Wallets saved');
    };
    $('#cpwf').onsubmit = async (e) => {
      e.preventDefault();
      $('#serr').textContent = '';
      const r = await FM.changePassword($('#pw0').value, $('#pw1').value, $('#pw2').value);
      if (!r.ok) return $('#serr').textContent = r.error;
      e.target.reset();
      $('#pwdate').textContent = 'Password changed just now.';
      FM.toast('Password updated');
    };
    $('#pwshow').onchange = () => ['pw0', 'pw1', 'pw2'].forEach(i => $('#' + i).type = $('#pwshow').checked ? 'text' : 'password');
    const drawSess = async () => {
      const s = await FM.sessions();
      const o = s.filter(x => !x.current);
      $('#sess').innerHTML = s.map(x => `<div class="li"><span class="ic"><i class="fas fa-${/iOS|Android/.test(x.device) ? 'mobile-alt' : 'laptop'}" aria-hidden="true"></i></span><div><b>${x.device}${x.current ? ' <span class="st ok">This device</span>' : ''}</b><small>${x.place} · ${x.current ? 'Active now' : ago(x.lastActive)}</small></div>${x.current ? '' : `<button type="button" class="btn ghost sm" data-end="${x.id}" aria-label="Sign out ${x.device}">Sign out</button>`}</div>`).join('') + (o.length ? '' : '<small style="display:block;padding-top:8px">No other devices are signed in.</small>');
    };
    $('#sess').onclick = async (e) => { const b = e.target.closest('[data-end]'); if (!b) return; if (await FM.logoutAll()) { FM.toast('Device signed out'); drawSess(); } };
    drawSess();
    const drawDz = () => {
      const ask = $('#dz').dataset.ask === 'true';
      $('#dz').innerHTML = `<h3><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> Log out of all devices</h3><small>Signs you out everywhere, including this device. Your earnings and settings are kept.</small><div style="margin-top:12px">${ask ? '<p style="margin:0 0 10px"><b>Log out of every device?</b></p><button type="button" class="btn danger" data-ok>Yes, log out everywhere</button> <button type="button" class="btn ghost" data-no>Cancel</button>' : '<button type="button" class="btn ghost danger" data-ask>Log out of all devices</button>'}</div>`;
    };
    $('#dz').onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if ('ask' in b.dataset) { $('#dz').dataset.ask = 'true'; drawDz(); return; }
      if ('no' in b.dataset) { $('#dz').dataset.ask = 'false'; drawDz(); return; }
      if ('ok' in b.dataset) { await FM.logoutAll(); FM.toast('Logged out of all devices'); setTimeout(() => location.href = 'index.html', 900); }
    };
    drawDz();
  }

})();