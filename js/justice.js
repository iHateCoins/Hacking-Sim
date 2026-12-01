// Fictional local case system. Not a representation of any real legal system.
import { DAY } from './clock.js';

export const JUSTICE={
  inquiryPoints:3, reviewPoints:6, inquiryDays:2, reviewDays:1,
  evidenceDays:14, duplicateMinutes:120, evidenceCap:80, historyCap:24,
  cashReserve:250, fineCap:3000, fineFraction:.20, restitutionFraction:.15,
  maxRestrictionDays:3
};
const money=n=>Math.max(0,Math.floor(Number.isFinite(n)?n:0));
export const justiceMethods={
  initJustice(){
    this.s.justice??={phase:'clear',due:null,seq:1,evidence:[],history:[],convictions:0,totalFines:0,totalRestitution:0,revision:0};
  },
  justicePoints(){
    return this.s.justice.evidence.reduce((n,e)=>n+(e.resolved?0:e.points),0);
  },
  justiceRestricted(){
    const j=this.s.justice;
    return !!j&&(j.phase==='review'||j.phase==='restricted')&&j.due>this.s.clock.min;
  },
  justiceNotice(subject,body,level='warn'){
    this.s.justice.revision++;
    this.mail('Greyline Civic Office',subject,body);
    this.onMessage('CASE STATUS: '+body,level);
  },
  justiceEvidence(detail){
    if(this.s.busted||!detail||!['trace','log','fraud'].includes(detail.kind))return;
    const j=this.s.justice,now=this.s.clock.min;
    if(detail.kind==='fraud'?!detail.txId:(!detail.target||detail.target===this.p.ip))return;
    // Trace and log review of the same fictional network incident are not
    // independent evidence. Heat can still rise, but a case counts it once.
    const key=detail.kind==='fraud'?'transaction:'+detail.txId:'network:'+detail.target;
    const duplicate=j.evidence.find(e=>e.key===key&&(detail.kind==='fraud'||now-e.t<JUSTICE.duplicateMinutes));
    const points=detail.kind==='log'?1:2;
    if(duplicate){
      if(!duplicate.resolved&&points>duplicate.points){duplicate.points=points;duplicate.kind=detail.kind;j.revision++;}
    }else{
      // Keep storage bounded without evicting outstanding case evidence.
      if(j.evidence.length>=JUSTICE.evidenceCap){
        const old=j.evidence.findLastIndex(e=>e.resolved);
        if(old>=0)j.evidence.splice(old,1);
        else {this.justiceAssess();return;}
      }
      j.evidence.unshift({id:j.seq++,key,t:now,kind:detail.kind,target:detail.label||'Simulated institution',points,
        restitution:detail.kind==='fraud'&&detail.victim&&detail.amount>0?{account:detail.victim,amount:money(detail.amount)}:null,resolved:false});
      j.revision++;
    }
    this.justiceAssess();
  },
  justiceAssess(){
    const j=this.s.justice,now=this.s.clock.min,points=this.justicePoints();
    if(this.s.busted||j.phase==='review'||j.phase==='restricted')return;
    if(points>=JUSTICE.reviewPoints||(points>=JUSTICE.inquiryPoints&&this.p.heat>=10)){
      j.phase='review';j.due=now+JUSTICE.reviewDays*DAY;
      this.justiceNotice('Formal case review','Documented incidents have triggered a fictional case review. Third-party bank transfers and new NullX purchases are temporarily restricted. A decision is due in one game day. Local work, defensive assignments and existing assets remain available.');
    }else if(points>=JUSTICE.inquiryPoints&&j.phase==='clear'){
      j.phase='inquiry';j.due=now+JUSTICE.inquiryDays*DAY;
      this.justiceNotice('Inquiry opened','Several recorded incidents are under review. No financial restriction is in effect. A preliminary decision is due in two game days.');
    }
  },
  justiceHistory(status,extra={}){
    const j=this.s.justice;
    j.history.unshift({id:j.seq++,t:this.s.clock.min,status,points:this.justicePoints(),...extra});
    if(j.history.length>JUSTICE.historyCap)j.history.length=JUSTICE.historyCap;
  },
  justiceResolveEvidence(){
    for(const e of this.s.justice.evidence)e.resolved=true;
  },
  justiceCollect(amount,dst,reason){
    let remaining=money(amount),paid=0;
    if(!this.acct(dst))return 0;
    for(const src of this.playerAccounts()){
      const n=Math.min(remaining,money(this.acctBalance(src)));
      if(n>0&&this.tx(src,dst,n,reason)){remaining-=n;paid+=n;}
      if(!remaining)break;
    }
    return paid;
  },
  justiceDecision(){
    const j=this.s.justice,points=this.justicePoints(),now=this.s.clock.min;
    const liquid=money(this.p.money)+money(this.p.savings);
    // Total collection is bounded and preserves a starter cash reserve.
    // Restitution is linked only to actual recorded victim-to-player transfers.
    let restitutionBudget=Math.min(Math.floor(liquid*JUSTICE.restitutionFraction),Math.max(0,liquid-JUSTICE.cashReserve));
    let restitution=0;
    for(const e of j.evidence.slice().reverse()){
      if(e.resolved||!e.restitution||!restitutionBudget)continue;
      const a=this.acct(e.restitution.account);
      if(!a||a.owner.type!=='person')continue;
      const n=this.justiceCollect(Math.min(restitutionBudget,e.restitution.amount),a.id,'Case restitution');
      restitution+=n;restitutionBudget-=n;
    }
    const fine=Math.min(JUSTICE.fineCap,250+points*100+j.convictions*200,Math.floor(liquid*JUSTICE.fineFraction),Math.max(0,liquid-restitution-JUSTICE.cashReserve));
    const paid=this.justiceCollect(fine,this.s.fin.extWorld,'Civic case assessment');
    j.convictions++;j.totalFines+=paid;j.totalRestitution+=restitution;
    const days=Math.min(JUSTICE.maxRestrictionDays,1+Math.floor((points-1)/6)+Math.floor((j.convictions-1)/2));
    this.justiceHistory('assessment',{fine:paid,restitution,days});
    this.justiceResolveEvidence();
    j.phase='restricted';j.due=now+days*DAY;
    this.p.heat=Math.min(this.p.heat,3);
    this.factionChange('wardens',-3,'Documented civic case assessment.');
    this.justiceNotice('Case decision','Case resolved: $'+paid.toLocaleString()+' assessment, $'+restitution.toLocaleString()+' restitution, '+days+' game day(s) of limited financial restrictions. No additional debt or hardware confiscation. Continue playing and recover.','err');
  },
  justiceTick(){
    const j=this.s.justice;if(!j||this.s.busted)return;
    const now=this.s.clock.min,minute=Math.floor(now);
    if(this.lastJusticeMinute===minute)return;
    this.lastJusticeMinute=minute;
    const length=j.evidence.length;
    // Keep unresolved inquiry/review evidence until the case closes.
    j.evidence=j.evidence.filter(e=>!e.resolved||now-e.t<=JUSTICE.evidenceDays*DAY);
    if(j.phase==='clear')j.evidence=j.evidence.filter(e=>e.resolved||now-e.t<=JUSTICE.evidenceDays*DAY);
    if(j.evidence.length!==length)j.revision++;
    if(j.phase==='inquiry'&&now>=j.due){
      this.justiceHistory('closed without assessment');this.justiceResolveEvidence();
      j.phase='clear';j.due=null;
      this.justiceNotice('Inquiry closed','The preliminary review closed without an assessment. No financial restriction.');
    }else if(j.phase==='review'&&now>=j.due)this.justiceDecision();
    else if(j.phase==='restricted'&&now>=j.due){
      j.phase='clear';j.due=null;
      this.justiceNotice('Restrictions lifted','Your temporary financial restrictions have ended. Normal banking and exchange access restored.','ok');
    }
    this.justiceAssess();
  },
  justiceScrutiny(){
    return ['inquiry','review'].includes(this.s.justice.phase) ? 0.10 : 0;
  },
  justiceStatus(){
    const j=this.s.justice,labels={clear:'No open case',inquiry:'Preliminary inquiry',review:'Formal review',restricted:'Temporary restrictions'};
    return {label:this.s.busted?'Legacy ended profile':labels[j.phase],points:this.justicePoints(),hours:j.due==null?null:Math.max(0,Math.ceil((j.due-this.s.clock.min)/60)),restricted:this.justiceRestricted()};
  }
};
