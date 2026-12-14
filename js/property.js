// Fictional housing and secured lending. All money moves through the existing ledger.
import { DAY } from './clock.js';
import { ECONOMIC_PROGRESSION } from './living.js';
export const OWNED_PROPERTIES=Object.freeze([
 {kind:'ownedHouse',name:'Starter house',price:100000,power:5000,servers:6},
 {kind:'ownedLarge',name:'Large house',price:180000,power:15000,servers:16},
 {kind:'ownedWorkshop',name:'Workshop',price:300000,power:30000,servers:32},
 {kind:'ownedWarehouse',name:'Warehouse',price:600000,power:100000,servers:64},
 {kind:'ownedFacility',name:'Computing facility',price:1500000,power:250000,servers:128}
]);
const nextDay=now=>(Math.floor(now/DAY)+1)*DAY;
export const STARTER_TERM=ECONOMIC_PROGRESSION.starterMortgageDays;
export const EXTENDED_TERM=600;
export const MIN_MORTGAGE_SCORE=620;
export function mortgageQuote(price,down=Math.round(price*.2),apr=ECONOMIC_PROGRESSION.starterAPR,days=ECONOMIC_PROGRESSION.starterMortgageDays){
 const principal=price-down,r=apr/365;
 return {price,down,principal,apr,days,payment:principal<=0?0:Math.ceil(r?principal*r/(1-(1+r)**(-days)):principal/days)};
}
export function mortgageTerms(listing){
 return listing.kind==='ownedHouse'?[STARTER_TERM,EXTENDED_TERM]:[STARTER_TERM];
}
// Match servicing's fractional interest carry and smaller final installment.
export function scheduledTotal(quote){
 let balance=quote.principal,carry=0,total=quote.down;
 for(let i=0;i<quote.days&&balance>0;i++){
  carry+=balance*quote.apr/365;
  const interest=Math.floor(carry);
  carry-=interest;
  balance+=interest;
  const paid=Math.min(balance,quote.payment);
  balance-=paid;
  total+=paid;
 }
 return total;
}
// Use the same move-in costs for the authenticated bank estimate and sale.
export function propertyCosts(g,listing,finance=true,days=STARTER_TERM){
 const l=g.s.living;
 const quote=mortgageQuote(listing.price,finance?Math.round(listing.price*.2):listing.price,undefined,days);
 const arrears=(l.rentArrears||0)+(l.netArrears||0);
 const utilities=g.utilityMoveCost?.()||0;
 const equity=l.owned?l.owned.price-(g.mortgage()?.balance||0):0;
 const cash=quote.down+arrears+utilities;
 return {quote,arrears,utilities,equity,cash,shortfall:Math.max(0,cash-equity-g.p.money)};
}
export const propertyMethods={
 propertyForSale(){
   const homes=this.garageListings();
   return OWNED_PROPERTIES.map((q,i)=>{const h=homes[i%homes.length];return h?{...q,id:'purchase:'+q.kind,owner:h.owner,network:h.id,district:h.district,location:h.location}:null;}).filter(Boolean);
 },
 propertyOwned(){return this.s.living.owned||null;},
 mortgage(){return this.s.fin.mortgage?.status==='active'?this.s.fin.mortgage:null;},
 mortgageView(){const owned=this.propertyOwned(),m=this.mortgage();return owned?{name:owned.name,price:owned.price,equity:Math.max(0,owned.price-(m?.balance||0)),balance:m?.balance||0,payment:m?.payment||0,arrears:m?Math.min(m.balance,Math.max(0,m.missed*m.payment-(m.arrearsPaid||0))):0,next:m?.nextDue??null,grace:m?.graceUntil??null}:null;},
 propertyBuy(id,finance=false,days=STARTER_TERM){
   const l=this.s.living,q=this.propertyForSale().find(x=>x.id===id),previous=l.owned,oldLoan=this.mortgage();
   if(!l.m25Start||this.s.busted||!this.livingFullInternet()||l.housing==='street'||!q||previous?.id===q.id)return {err:'Connect from a property and choose a different available property.'};
   if(this.homeNet.machines.length-2>q.servers||this.livingEquipmentWatts()>q.power||(previous?.racks||0)>Math.ceil(q.servers/8))return {err:'The property cannot accommodate your equipment.'};
   const seller=this.world.sim.people[q.owner],bank=this.world.sim.orgs[this.p.bank];
   if(finance&&!mortgageTerms(q).includes(days))return {err:'Choose an available mortgage term.'};
   const {quote,arrears,equity,shortfall}=propertyCosts(this,q,finance,days);
   const oldBank=oldLoan&&this.world.sim.orgs[oldLoan.bank];
   if(!seller?.accChk||!this.acct(seller.accChk)||equity<0||shortfall>0||oldLoan&&!this.acct(oldBank?.accOp))return {err:'Insufficient funds, equity or seller/lender unavailable.'};
   let lendingScore=null;
   if(finance){
     const score=lendingScore=this.creditScore?.()??480;
     if(score<MIN_MORTGAGE_SCORE){this.creditLendingDecision?.(bank?.id,q.id,score,false);this.creditDeclined?.();return {err:'Mortgage declined: credit score '+score+'; minimum '+MIN_MORTGAGE_SCORE+'. Check your mail.'};}
     if(!bank?.accOp||!this.acct(bank.accOp))return {err:'Mortgage lender unavailable.'};
     this._bankLiquidity(bank,quote.principal+this._reserveTarget(bank));
     if(this.acctBalance(bank.accOp)<quote.principal+this._reserveTarget(bank))return {err:'The lender cannot fund this mortgage. Choose a less expensive property or pay cash.'};
   }
   if(previous){
     if(oldLoan?.balance&&!this.tx(this.s.fin.extWorld,oldBank.accOp,oldLoan.balance,'Property trade-in mortgage settlement'))return {err:'Previous mortgage settlement unavailable.'};
     if(equity&&!this.tx(this.s.fin.extWorld,this.p.accChk,equity,'Property trade-in equity'))return {err:'Previous property settlement unavailable.'};
     if(oldLoan){oldLoan.balance=0;oldLoan.status='sold';oldLoan.missed=0;oldLoan.graceUntil=null;}
   }
   if(!this.tx(this.p.accChk,seller.accChk,quote.down,'Property purchase: '+q.name))return {err:'Purchase unavailable.'};
   if(finance&&!this.tx(bank.accOp,seller.accChk,quote.principal,'Secured mortgage disbursement')){
     this.tx(seller.accChk,this.p.accChk,quote.down,'Cancelled purchase refund');return {err:'Mortgage funding failed.'};
   }
   if(arrears)this.spend(arrears,'Outstanding rental bills');this.utilityClose?.();
   this.livingDisconnect();Object.assign(l,{housing:q.kind,owned:{...q,racks:previous?.racks||0,acquired:this.s.clock.min},propertyId:q.id,rentalLimits:null,rentOwner:null,rentRate:0,rentBase:0,garageId:null,garageOwner:null,garageNeighborIds:null,district:q.district,location:q.location,paidUntil:null,graceUntil:null,rentArrears:0,netArrears:0,netUntil:null,netGraceUntil:null,link:q.kind==='ownedHouse'?'wired':'coffee',wiredTier:0,isp:null});
   if(l.lease){l.lease.nextAt=null;l.lease.decision=null;}
   l.linkLab.work=null;this.p.hw.net=0;
   if(finance)this.s.fin.mortgage={id:'mortgage-'+this.s.fin.loanSeq++,bank:bank.id,property:q.id,principal:quote.principal,balance:quote.principal,apr:quote.apr,payment:quote.payment,days:quote.days,nextDue:nextDay(this.s.clock.min),missed:0,graceUntil:null,interestCarry:0,status:'active',paid:0};
   else delete this.s.fin.mortgage;
   if(finance)this.creditLendingDecision?.(bank.id,q.id,lendingScore,true,this.s.fin.mortgage.id);
   l.revision++;this.utilityStart?.();this.livingRefreshDevices();this.syncHomeFirewall();
   this.mail('Prestige Property','Purchase completed',q.name+' is yours. '+(finance?'Your daily mortgage payment is $'+quote.payment+'.':'No mortgage is outstanding.'));
   return {ok:true,message:'Purchased '+q.name+'. '+(q.kind==='ownedHouse'?'Included 56 kbps wired service connected. Upgrade through Living & Network.':'Select an internet subscription to activate infrastructure.')};
 },
 mortgagePay(amount,scheduled=false){
   const m=this.mortgage();if(!m||!Number.isSafeInteger(amount)||amount<=0)return {err:'No active mortgage or invalid amount.'};
   const bank=this.world.sim.orgs[m.bank],pay=Math.min(amount,m.balance);
   if(!bank?.accOp||this.p.money<pay||!this.tx(this.p.accChk,bank.accOp,pay,scheduled?'Daily mortgage payment':'Mortgage principal payment'))return {err:'Insufficient checking funds or lender unavailable.'};
   m.balance-=pay;m.paid+=pay;
   if(m.missed&&!scheduled){m.arrearsPaid=(m.arrearsPaid||0)+pay;const cleared=Math.min(m.missed,Math.floor(m.arrearsPaid/m.payment));m.missed-=cleared;m.arrearsPaid-=cleared*m.payment;if(!m.missed){m.arrearsPaid=0;m.graceUntil=null;}}
   if(!m.balance){m.status='paid';m.missed=0;m.graceUntil=null;this.mail('Prestige Property','Mortgage paid in full','Your property is now owned outright.');}
   this.s.living.revision++;return {ok:true,amount:pay,message:'Mortgage payment posted.'};
 },
 mortgageTick(){
   const m=this.mortgage(),now=this.s.clock.min;if(!m||!this.propertyOwned())return;
   // Accrue interest once per daily boundary, retaining fractional dollars.
   while(now>=m.nextDue&&m.status==='active'){
     m.interestCarry+=m.balance*m.apr/365;
     const interest=Math.floor(m.interestCarry);m.interestCarry-=interest;m.balance+=interest;
     m.missed++;m.nextDue+=DAY;
   }
   if(m.missed){
     const due=Math.min(m.balance,Math.max(0,m.missed*m.payment-(m.arrearsPaid||0)));
     if(this.p.money>=due&&this.mortgagePay(due,true).ok){m.missed=0;m.arrearsPaid=0;m.graceUntil=null;this.creditPayment?.(true);}
     else if(m.graceUntil==null){m.graceUntil=now+ECONOMIC_PROGRESSION.rentGraceDays*DAY;this.creditPayment?.(false);this.mail('Mortgage servicing','Mortgage overdue','Pay the outstanding scheduled amount within three days to avoid foreclosure.');}
     else if(now>=m.graceUntil){m.status='foreclosed';m.forfeited=Math.max(0,this.propertyOwned().price-m.balance);m.balance=0;m.missed=0;m.graceUntil=null;this.creditPayment?.(false);this.livingEvict('Mortgage foreclosure. Property equity forfeited.');}
   }
 },
 propertySell(listingId){
   const l=this.s.living,owned=l.owned,m=this.mortgage(),q=this.propertyListings().find(x=>x.id===listingId);
   if(this.s.busted||!owned||!q||owned.racks||!this.livingFullInternet()||!this.livingCanMove(q.kind,q))return {err:'Select a rental that can accommodate your equipment.'};
   const balance=m?.balance||0,arrears=(l.rentArrears||0)+(l.netArrears||0),equity=owned.price-balance;
   if(equity<0||this.p.money+equity<4*q.daily+arrears+(this.utilityMoveCost?.()||0))return {err:'Insufficient equity and cash to settle and relocate.'};
   const bank=m&&this.world.sim.orgs[m.bank];
   // Market buyback is an explicit external purchase, not free ledger creation.
   if(balance&&(!bank?.accOp||!this.tx(this.s.fin.extWorld,bank.accOp,balance,'Property resale mortgage settlement')))return {err:'Lender settlement unavailable.'};
   if(equity&&!this.tx(this.s.fin.extWorld,this.p.accChk,equity,'Property resale equity'))return {err:'Property settlement unavailable.'};
   if(m){m.balance=0;m.status='sold';m.missed=0;m.graceUntil=null;}
   l.owned=null;return this.livingRent(q.kind,q.id);
 }
};
