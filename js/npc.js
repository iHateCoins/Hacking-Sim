// Living NPCs: persistent personalities, dynamic circumstances, and lightweight
// utility-based decisions that read the existing simulation and feed back into
// it — money moves through the real ledger, job changes through the real labour
// market, and correspondence through a real email system. Mixed onto
// Game.prototype. No external AI, no scripted storylines: every choice is scored
// from the NPC's own state, so behaviour is emergent and discoverable (by, say,
// breaking into someone's webmail). All fictional and in-memory.

import { RNG } from './rng.js';
import { payFor } from './sim.js';
import { decisionCandidates, executeDecision } from './npc-decisions.js';
import { updateIntent, objectiveUtility, recordIntentOutcome } from './npc-goals.js';
import { observeExperience, rememberDecision, rememberAchievement, experienceUtility } from './npc-memory.js';
import { npcHardwareQuote,npcBuyHardware } from './npc-hardware.js';
import { recordRelationshipContact,relationshipTone,playerImpression,recordPlayerContact,replyLikelihood,relationshipNeed,contactPriority } from './relationships.js';

const DAY = 1440;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Personality seeds per base trait; each attribute is jittered per person.
const BASE = {
  careless: { ambition: .5, sociability: .6, frugality: .2, risk: .8, honesty: .35, loyalty: .4 },
  average: { ambition: .5, sociability: .5, frugality: .5, risk: .5, honesty: .55, loyalty: .55 },
  careful: { ambition: .55, sociability: .45, frugality: .75, risk: .25, honesty: .75, loyalty: .7 },
  paranoid: { ambition: .5, sociability: .25, frugality: .8, risk: .15, honesty: .8, loyalty: .6 },
};
const SMALL_TALK = [
  { subj: 'coffee?', body: 'free this week? been meaning to catch up.' },
  { subj: 'that thing', body: 'still thinking about what you said. you were probably right.' },
  { subj: 'weekend', body: 'any plans? might do something if the weather holds.' },
  { subj: 'checking in', body: 'how are things? feels like ages.' },
];

export const npcMethods = {
  // ---- setup ----
  initNpc() {
    if (!this.s.npc) this.s.npc = { cursor: 0, replies: [] };
    const sim = this.world.sim;
    const r = new RNG('npc:' + this.s.seed);
    for (const id of sim.order) this._ensurePersona(sim.people[id], r);
    // The player's own webmail account (separate from the operator inbox).
    const p = this.s.player;
    if (!p.email) {
      p.email = `${p.user}@${this._pickProvider(r)}`;
      p.emailPw = p.emailPw || this._word(r) + r.int(10, 99);
      p.mail = p.mail || []; p.sent = p.sent || [];
      this.mail('Prestige Mail', 'Your webmail is live', `Your public email account is ready.\n\n  address: ${p.email}\n  password: ${p.emailPw}\n\nSign in at ${p.email.split('@')[1]} from the Browser to read and send mail. People you contact may write back.`);
    }
  },
  _pickProvider(r) { const D = this.world.sim; return r.pick(['mailbox.net', 'postbox.org', 'quicksend.com', 'cloudpost.net', 'inbox.io']); },
  _word(r) { return r.pick(['river', 'copper', 'ember', 'quartz', 'harbor', 'cedar', 'violet', 'cobalt']); },
  _ensurePersona(p, r) {
    if (!p.persona) {
      const b = BASE[p.trait] || BASE.average;
      const j = (v) => clamp(v + (r.next() - 0.5) * 0.3, 0.02, 0.98);
      p.persona = { ambition: j(b.ambition), sociability: j(b.sociability), frugality: j(b.frugality), risk: j(b.risk), honesty: j(b.honesty), loyalty: j(b.loyalty) };
    }
    if (p.satisfaction == null) p.satisfaction = clamp(0.5 + (r.next() - 0.5) * 0.3, 0.1, 0.9);
    if (p.lifestyle == null) p.lifestyle = 0.52 + r.next() * 0.26;
    if (p.goal === undefined) p.goal = null;
    if (!p.sent) p.sent = [];
  },

  // ---- email ----
  personByEmail(addr) {
    const a = (addr || '').toLowerCase();
    if (this.s.player.email && this.s.player.email.toLowerCase() === a) return { player: true };
    for (const id of this.world.sim.order) { const p = this.world.sim.people[id]; if (p.email && p.email.toLowerCase() === a) return { personId: id }; }
    return null;
  },
  _inboxOf(ref) { return ref.player ? this.s.player.mail : this.world.sim.people[ref.personId].mail; },
  _sentOf(ref) { return ref.player ? this.s.player.sent : this.world.sim.people[ref.personId].sent; },
  _trim(arr, cap) { if (arr && arr.length > cap) arr.splice(0, arr.length - cap); },
  // Deliver one message: into the recipient's inbox and the sender's sent box,
  // timestamped, with bounded histories.
  sendEmail(fromAddr, toAddr, subj, body, attachments=[], structured=null) {
    const to = this.personByEmail(toAddr);
    if (!to) return { ok: false };
    const msg = { from: fromAddr, to: toAddr, subj: subj || '(no subject)', body: body || '', t: this.s.clock.min, read: false, ...(attachments.length?{attachments:attachments.map(({name,content,executable})=>({name,content,executable:!!executable}))}:{}), ...(structured?{structured}: {}) };
    const inbox = this._inboxOf(to); if (!inbox) return { ok: false };
    inbox.push(msg); this._trim(inbox, to.player ? 40 : 24);
    const from = this.personByEmail(fromAddr);
    if (from) { const sent = this._sentOf(from); if (sent) { sent.push({ ...msg, read: true }); this._trim(sent, from.player ? 20 : 12); } }
    this.npcMailAudit?.(from,to,msg);
    if(from?.personId!=null&&to.personId!=null)recordRelationshipContact(this,from.personId,to.personId,'mail');
    return { ok: true, msg };
  },
  // The player composes/replies from webmail; NPCs may answer after a short delay.
  playerSendEmail(toAddr, subj, body, attachments=[]) {
    const res = this.sendEmail(this.s.player.email, toAddr, subj, body,attachments);
    if (!res.ok) { this.sendEmail('mailer-daemon@prestige-mail', this.s.player.email, 'Delivery failed', `No account at ${toAddr}. The message was not delivered.`); return { ok: false }; }
    const to = this.personByEmail(toAddr);
    if (to && to.personId != null) {
      const p = this.world.sim.people[to.personId];
      const first=recordPlayerContact(this,p.id,'mail','received');
      // One reply opportunity per resident/day. Repeated messages cannot reroll it.
      const day=Math.floor(this.s.clock.min/DAY),rng=new RNG('rep:'+this.s.seed+':'+p.id+':'+day);
      if (first&&!this.s.npc.replies.some(q=>q.npc===p.id)&&rng.next()<replyLikelihood(this,p)) {
        this.s.npc.replies.push({ at: this.s.clock.min + rng.int(1,10)*60, npc: p.id, subj: (subj || '').slice(0, 60) });
        this._trim(this.s.npc.replies, 40);
      }
    }
    return res;
  },
  // Deliver any scheduled replies that have come due. Called every tick so a
  // reply lands at (not after) its intended time, not only on the daily step.
  _processReplies() {
    if (!this.s.npc || !this.s.npc.replies || !this.s.npc.replies.length) return;
    const due = this.s.npc.replies.filter(q => q.at <= this.s.clock.min);
    if (!due.length) return;
    this.s.npc.replies = this.s.npc.replies.filter(q => q.at > this.s.clock.min);
    for (const q of due) {
      const p = this.world.sim.people[q.npc];
      if (!p) continue;
      const honest = p.persona.honesty > 0.5;
      const warm = p.persona.sociability > 0.5;
      const impression=playerImpression(this,p.id,'mail');
      const familiar=(impression?.trust||0)>=20&&(impression?.replies||0)>=4;
      const body = familiar
        ? (warm?'Good to hear from you again. How have things been going?':'Thanks for keeping in touch. I have a moment to catch up.')
        : warm
        ? (honest ? 'good to hear from you. yeah, let\'s sort something out — I\'m around.' : 'hey! all good here. what did you need exactly?')
        : (honest ? 'got your message. I can help, within reason. say more.' : 'who gave you this address? what\'s this about.');
      if(this.sendEmail(p.email, this.s.player.email, 're: ' + (q.subj || 'your message'), body).ok)recordPlayerContact(this,p.id,'mail','answered');
    }
  },

  // ---- decisions ----
  npcStep(days) {
    const sim = this.world.sim;
    const r = new RNG(`npc:${this.s.seed}:${this.s.econ.day}`);
    this._processReplies();
    const N = sim.order.length; if (!N) return;
    const slice = Math.min(Math.ceil(N*14/150), N);
    for (let k = 0; k < slice; k++) {
      const p = sim.people[sim.order[(this.s.npc.cursor + k) % N]];
      if (!p) continue;
      this._ensurePersona(p, r);
      this._driftSatisfaction(p, r);
      this._npcDecide(p, r);
    }
    this.s.npc.cursor = (this.s.npc.cursor + slice) % N;
  },

  _monthlyNeed(p) { return Math.round(this._residentDailyCosts(p) * 30); },
  _financialStress(p) {
    const need = this._monthlyNeed(p);
    const runway = this.acctBalance(p.accChk) / Math.max(300, need);
    let s = clamp(1.1 - runway, 0, 1);
    const inc = p.salary ? p.salary / 12 : 1000;
    const pay = this.loansOf(p.id).reduce((a, l) => a + l.payment, 0);
    if (pay > inc * 0.35) s = Math.min(1, s + 0.25);
    if (!p.employer) s = Math.min(1, s + 0.2);
    return s;
  },
  _driftSatisfaction(p, r) {
    if (!p.employer) { p.satisfaction = clamp((p.satisfaction ?? 0.5) * 0.92, 0.05, 0.95); return; }
    const fair = payFor(p.role || 'staff') || p.salary || 1;
    let d = clamp((p.salary - fair) / Math.max(fair, 1), -0.5, 0.5) * 0.08 + (r.next() - 0.5) * 0.07;
    p.satisfaction = clamp((p.satisfaction ?? 0.5) + d, 0.05, 0.95);
  },

  _hiringOrg(p, r) {
    const orgs = Object.values(this.world.sim.orgs).filter(o => o.id !== p.employer && (o.cash || 0) >= 0 && o.employees.length < o.sizeTarget * 1.5);
    return orgs.length ? r.pick(orgs) : null;
  },
  _emailContact(p, subj, body, r) {
    if (!p.contacts || !p.contacts.length) return;
    const pool=p.contacts.map(id=>this.world.sim.people[id]).filter(q=>q?.email&&q!==p);
    if(!pool.length)return false;
    let draw=r.next()*pool.reduce((sum,q)=>sum+contactPriority(this,p.id,q.id),0);
    const c=pool.find(q=>(draw-=contactPriority(this,p.id,q.id))<0)||pool.at(-1);
    if (c && c.email) {
      const tone=relationshipTone(this,p.id,c.id);
      const text=tone==='close acquaintance'||tone==='household member'?'Hey '+(c.first||c.full.split(' ')[0])+', '+body:tone==='coworker'?'Hi '+(c.first||c.full.split(' ')[0])+', '+body:body;
      return this.sendEmail(p.email,c.email,subj,text).ok===true;
    }
    return false;
  },

  _npcDecide(p, r) {
    this._checkGoal(p, r);
    const stress = this._financialStress(p);
    observeExperience(p,this.s.clock.min,stress);
    const per = p.persona;
    const need = this._monthlyNeed(p);
    const bal = this.acctBalance(p.accChk);
    const sav = this.acctBalance(p.accSav);
    const {list:acts,add:offer}=decisionCandidates(r);
    const add=(id,u,run)=>offer(id,experienceUtility(p,id,objectiveUtility(p,id,u),this.s.clock.min),run);

    // Save surplus when comfortable and frugal.
    if (stress < 0.35 && bal > need * 2.5) add('save',per.frugality * (1 - stress) * 0.8, () => {
      const amt = Math.round((bal - need * 2) * 0.4); return amt > 50 && !!this.tx(p.accChk, p.accSav, amt, 'To savings');
    });
    // Draw from savings under strain.
    if (stress > 0.5 && sav > 0) add('withdraw',stress * 0.9, () => {
      const amt = Math.min(sav, Math.round(need)); return amt > 0 && !!this.tx(p.accSav, p.accChk, amt, 'From savings');
    });
    // Cut back spending under strain.
    if (stress > 0.5 && p.lifestyle > 0.4) add('cutSpending',stress * per.frugality, () => {
      p.lifestyle = Math.max(0.3, p.lifestyle - 0.08);
      if (r.chance(0.3)) this._emailContact(p, 'tight month', 'money\'s a bit tight right now, cutting back. don\'t mention it to anyone.', r);
      return true;
    });
    // Loosen up when comfortable again.
    if (stress < 0.25 && p.lifestyle < 0.8) add('raiseSpending',(1 - stress) * (1 - per.frugality) * 0.5, () => {
      p.lifestyle = Math.min(0.85, p.lifestyle + 0.05);
      return true;
    });
    // Borrow when strained and willing to take the risk.
    if (stress > 0.55 && p.employer && per.risk > 0.4 && this.loansOf(p.id).length < 2) add('borrow',stress * per.risk, () => {
      const loan = this.requestLoan(p.id, Math.round(need * r.int(3, 8)), r);
      if (loan) this.recordEvent('finance', 0, `${p.full} took out a loan.`, false);
      return !!loan;
    });
    // Reach out socially.
    if (per.sociability > 0.45 && p.contacts && p.contacts.length) add('contact',per.sociability * 0.4 * (0.5 + r.next() * 0.5)+.08*relationshipNeed(this,p), () => {
      const t = r.pick(SMALL_TALK); return this._emailContact(p, t.subj, t.body, r)===true;
    });
    const workingAge = p.age >= 20 && p.age <= 67;
    // Ambitious + unhappy employees look to move.
    if (workingAge && p.employer && p.satisfaction < 0.4 && per.ambition > 0.5) add('changeJob',per.ambition * (1 - p.satisfaction) * 0.7, () => {
      const dest = this._hiringOrg(p, r);
      if (dest && r.chance(0.6)) {
        const fromName = this.world.sim.orgs[p.employer] ? this.world.sim.orgs[p.employer].name : 'my old job';
        this.unemployPerson(p); this.employPerson(p, dest, r);
        p.satisfaction = clamp(p.satisfaction + 0.25, 0.1, 0.95);
        this.recordEvent('labor', 0, `${p.full} left ${fromName} for ${dest.name}.`, false, { org: dest.id });
        this._emailContact(p, 'news', `started at ${dest.name} this week. better pay, fresh start.`, r);
        return p.employer===dest.id;
      }
      return false;
    });
    // Ambitious unemployed (of working age) look for work.
    if (workingAge && !p.employer && (p.jobSearchUntil||0)<=this.s.clock.min && per.ambition > 0.3) add('findJob',per.ambition * 0.6, () => {
      const dest = this._hiringOrg(p, r);
      if (dest) {
        this.employPerson(p, dest, r);
        p.satisfaction = clamp(p.satisfaction + 0.2, 0.1, 0.9);
        this.recordEvent('labor', 0, `${dest.name} hired ${p.full} as ${p.role}.`, false, { org: dest.id });
        this._emailContact(p, 'finally', `got hired at ${dest.name}. about time.`, r);
        return p.employer===dest.id;
      }
      return false;
    });

    const quote=npcHardwareQuote(this,p);
    if(quote)add('upgradeHardware',.35+.35*(p.intent.priorities.technology||0)+(quote.researched?.12:0),()=>npcBuyHardware(this,p,quote));
    const outcome=executeDecision(p,acts,this.s.clock.min);
    recordIntentOutcome(p,outcome);
    rememberDecision(p,outcome);
    this._checkGoal(p,r,false);
    return outcome;
  },

  // Existing financial/career goal messages remain grounded in observed completion.
  _checkGoal(p, r, allowNew=true) {
    const completed=updateIntent(this,p,allowNew);
    const notes={payoff:'paid the loan off. never again.',save:'finally hit my savings target. feels good.',promotion:'got a bump at work. earned it.'};
    // Independent seeded stream so goal announcements cannot perturb action selection.
    for(const kind of completed){
      rememberAchievement(p,kind,this.s.clock.min);
      if(notes[kind])this._emailContact(p,'good news',notes[kind],new RNG('goal-complete:'+this.s.seed+':'+p.id+':'+kind+':'+this.s.clock.min));
    }
  },
};
