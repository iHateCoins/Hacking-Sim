import {recordReceipt} from './living.js';
// Commerce & competition: businesses sell procedurally-generated products and
// services to identifiable customers, residents buy by need and preference,
// firms earn reputation, adjust prices and compete for market share, and some
// trade with each other (B2B). Every purchase is a real ledger transaction.
// Mixed onto Game.prototype. Designed to be owner-agnostic: nothing here assumes
// a firm is NPC-controlled, so a player-owned business can later trade under the
// same rules. All fictional and in-memory.

import { RNG } from './rng.js';
import { recordPublicReview,checkoutDay,openCheckout,recordCheckout,recordDiversion } from './business-public.js';
import { rememberPurchase, vendorAffinity } from './npc-memory.js';
import { supplierWeight,businessOrder } from './npc-business.js';
import * as D from './data.js';

// Product templates by organization kind: [name, category, base price].
const CATALOG = {
  retail: [['Groceries', 'groceries', 42], ['Household goods', 'household', 60], ['Apparel', 'apparel', 78]],
  clinic: [['Clinic visit', 'health', 135], ['Prescription', 'health', 55]],
  utility: [['Utility service', 'utilities', 95]],
  logistics: [['Courier delivery', 'shipping', 38]],
  tech: [['Device repair', 'repair', 120], ['Software license', 'software', 85]],
  law: [['Legal consultation', 'legal', 220]],
  news: [['News subscription', 'media', 16]],
  school: [['Course enrollment', 'education', 320]],
};
// Categories residents buy routinely vs. occasionally.
const ESSENTIAL = ['groceries', 'utilities'];
const OCCASIONAL = ['household', 'apparel', 'media', 'health', 'shipping', 'repair'];
// Firms that buy services from other firms, and what they tend to source.
const B2B_SUPPLY = ['utilities', 'shipping', 'software', 'repair'];

export const commerceMethods = {
  // ---- setup ----
  initCommerce() {
    if (!this.s.commerce) this.s.commerce = { seq: 1, cursor: 0 };
    const r = new RNG('com:' + this.s.seed);
    for (const org of Object.values(this.world.sim.orgs)) this._openCommerce(org, r);
  },
  _openCommerce(org, r) {
    if (!org.commerce) {
      org.commerce = {
        priceFactor: 1, reputation: 0.4 + r.next() * 0.25, satisfaction: 0.5,
        day: { cust: 0, rev: 0, units: 0 }, last: { cust: 0, rev: 0, units: 0 },
      };
    }
    if (!org.products) {
      const tpl = CATALOG[org.kind] || [];
      org.products = tpl.map(([name, cat, base]) => ({ id: 'pr' + (this.s.commerce.seq++), name, cat, base, quality: 0.3 + r.next() * 0.6 }));
    }
  },
  priceOf(org, prod) { return Math.max(1, Math.round(prod.base * (org.commerce ? org.commerce.priceFactor : 1))); },
  productByCat(org, cat) { return (org.products || []).find(p => p.cat === cat) || null; },
  _sellers(cat) { const out = []; for (const o of Object.values(this.world.sim.orgs)) if (o.products && o.products.some(p => p.cat === cat)) out.push(o); return out; },
  marketShare(org) {
    if (!org.commerce) return 0;
    let sector = 0; for (const o of Object.values(this.world.sim.orgs)) if (o.kind === org.kind && o.commerce) sector += o.commerce.last.rev;
    return sector > 0 ? org.commerce.last.rev / sector : 0;
  },
  _weighted(opts, r) {
    let tot = 0; for (const o of opts) tot += o.w;
    let x = r.next() * tot;
    for (const o of opts) { x -= o.w; if (x <= 0) return o; }
    return opts[opts.length - 1];
  },
  _recordSale(org, price, quality, frugality) {
    const c = org.commerce; if (!c) return;
    c.day.rev += price; c.day.cust++; c.day.units++;
    const sat = clamp((quality != null ? quality : 0.5) - (c.priceFactor - 1) * (0.5 + frugality), 0, 1);
    c.satisfaction = c.satisfaction * 0.9 + sat * 0.1;
    return sat;
  },

  // ---- individual purchasing ----
  // A buyer (resident or, later, the player) spends up to `budget` across a few
  // real purchases, choosing firms by price, quality and reputation. Returns the
  // amount actually spent.
  commerceBuy(buyer, budget, frugality, r) {
    if (!buyer || !buyer.accChk) return 0;
    const cats = ESSENTIAL.slice();
    if (r.chance(0.5)) cats.push('household');
    if (r.chance(0.25)) cats.push(r.pick(OCCASIONAL));
    let spent = 0, buys = 0;
    for (const cat of cats) {
      if (budget - spent < 12 || buys >= 3) break;
      const opts = [];
      for (const org of this._sellers(cat)) {
        const prod = this.productByCat(org, cat); if (!prod) continue;
        const price = this.priceOf(org, prod);
        if (price > budget - spent) continue;
        const c = org.commerce;
        const affinity = 1 / Math.pow(Math.max(0.5, c.priceFactor), 0.6 + frugality);
        opts.push({ org, prod, price, w: ((0.3 + c.reputation) * (0.5 + prod.quality) * affinity + 0.01) * vendorAffinity(buyer,org,this.s.clock.min) });
      }
      if (!opts.length) continue;
      let pick = this._weighted(opts, r);
      const hold=openCheckout(this);
      const diverted=hold&&hold.org===pick.org.id;
      if(diverted){
        const alternatives=opts.filter(x=>x.org.id!==hold.org);
        if(!alternatives.length)continue;
        // Keep the city's shared random sequence independent of rerouting.
        pick=this._weighted(alternatives,new RNG([this.s.seed,hold.id,buyer.id,cat,this.s.econ.day].join('|')));
      }
      const tx = this.tx(buyer.accChk, pick.org.accOp, pick.price, `Purchase: ${pick.prod.name}`);
      if(!tx)continue;
      const satisfaction=this._recordSale(pick.org, pick.price, pick.prod.quality, frugality);
      if(this.world.sim.people[buyer.id]===buyer)rememberPurchase(buyer,pick.org,satisfaction,this.s.clock.min,tx,!!diverted);
      if(diverted)recordDiversion(this,hold,pick.org,tx,buyer,satisfaction);
      recordCheckout(this,pick.org,tx);
      recordPublicReview(this,buyer,pick.org,pick.prod,satisfaction,tx);
      spent += pick.price; buys++;
    }
    return spent;
  },
  // Aggregate consumer spending that wasn't itemized this day is still booked as
  // revenue against firms (reputation-weighted), so metrics and competition
  // reflect the whole town, not only the itemized shoppers.
  recordAggregateSale(org, amount) {
    const c = org.commerce; if (!c || amount <= 0) return;
    c.day.rev += amount; c.day.units += amount > 0 ? 1 : 0;
    c.day.cust += Math.max(1, Math.round(amount / 60));
  },

  // ---- daily competition pass (run at the start of the economic day) ----
  commerceBegin(days) {
    checkoutDay(this);
    const r = new RNG(`com:${this.s.seed}:${this.s.econ.day}`);
    const orgs = Object.values(this.world.sim.orgs);
    for (const org of orgs) {
      this._openCommerce(org, r);
      const c = org.commerce;
      c.last = c.day; c.day = { cust: 0, rev: 0, units: 0 };
      // Reputation drifts toward recent customer satisfaction.
      c.reputation = clamp(c.reputation * 0.94 + c.satisfaction * 0.06, 0.05, 0.98);
    }
    // Price adjustment: firms losing share trim prices; firms with strong share
    // and healthy cash raise them. Bounded either way.
    const byKind = {};
    for (const org of orgs) if (org.products && org.products.length) (byKind[org.kind] ??= []).push(org);
    for (const kind in byKind) {
      const group = byKind[kind];
      const avg = group.reduce((s, o) => s + this.marketShare(o), 0) / group.length;
      for (const org of group) {
        const share = this.marketShare(org), c = org.commerce;
        if (avg > 0 && share < avg * 0.7 && c.priceFactor > 0.78) c.priceFactor = Math.max(0.7, c.priceFactor * 0.97);
        else if (avg > 0 && share > avg * 1.3 && c.priceFactor < 1.35 && (org.cash || 0) > 3000) c.priceFactor = Math.min(1.4, c.priceFactor * 1.03);
      }
    }
    // B2B: a few firms buy a service from a supplier, forming trade relationships
    // and shifting money between firms (zero-sum internally — pure competition).
    const suppliersByCat = {};
    for (const cat of B2B_SUPPLY) suppliersByCat[cat] = this._sellers(cat);
    const buyers = r.shuffle(orgs.filter(o => o.accOp && o.employees.length)).slice(0, Math.max(6,Math.round(this.world.sim.order.length*6/150)));
    for (const buyer of buyers) {
      const cat = r.pick(B2B_SUPPLY);
      const pool = (suppliersByCat[cat] || []).filter(s => s.id !== buyer.id);
      if (!pool.length) continue;
      const opts = pool.map(s => ({ org: s, w: (0.3 + s.commerce.reputation)*supplierWeight(buyer,s) }));
      const supplier = this._weighted(opts, r).org;
      const prod = this.productByCat(supplier, cat);
      const amount = Math.round(this.priceOf(supplier, prod) * (1 + buyer.employees.length * 0.3));
      const reserve=buyer.operatingPlan?.mode==='conserve'?Math.max(2000,Math.min(buyer.operatingPlan.reserve,4000)):2000;
      if ((buyer.cash || 0) > amount + reserve) {
        const tx=this.tx(buyer.accOp, supplier.accOp, amount, `B2B: ${prod.name}`);
        if(tx){this._recordSale(supplier, amount, prod.quality, 0.4);businessOrder(this,buyer,supplier,prod,amount,tx);}
      }
    }
  },

  // ---- player storefront ----
  // Listings a firm offers the player. Tech firms sell useful kit (hardware and
  // tools) and fund themselves from the sale; others list their catalogue for
  // reference (authoritative prices/quality).
  storeListings(org) {
    const out = [];
    if (org.kind === 'tech') {
      // Components are now purchased through the dedicated hardware markets.
      for (const it of D.SHOP_ITEMS) if (!this.hasItem(it.id)) out.push({ id: 'tool:' + it.id, name: it.name, sub: it.desc, price: it.price, kind: 'tool' });
    }
    for (const prod of (org.products || [])) out.push({ id: 'pr:' + prod.id, name: prod.name, sub: prod.cat, price: this.priceOf(org, prod), quality: prod.quality, kind: 'info' });
    return out;
  },
  buyFromStore(orgId, listingId) {
    const org = this.world.sim.orgs[orgId];
    if (!org || !org.accOp) return { err: 'This business is unavailable.' };
    const L = this.storeListings(org).find(x => x.id === listingId);
    if (!L) return { err: 'No such item.' };
    if (L.kind === 'info') return { err: 'That is sold in person, not online.' };
    if(!this.livingWorkReady())return {err:'Join Relay to access specialist tools.'};
    if (this.p.money < L.price) return { err: `Not enough money. ${L.name} costs $${L.price}.` };
    const sale=this.tx(this.p.accChk, org.accOp, L.price, `${L.kind === 'hw' ? 'Hardware' : 'Tool'}: ${L.name}`);
    if(!sale)return {err:'Payment declined.'};
    const receipt=recordReceipt(this,org.name,L.name,L.price);
    Object.assign(receipt,{org:org.id,sale:sale.id});
    this._recordSale(org, L.price, 0.7, 0.4);
    this.p.items.push(L.id.slice(5));
    return { ok: `Bought ${L.name} from ${org.name}. Balance $${this.p.money}.` };
  },
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
