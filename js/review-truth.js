// Public categories define hypotheses; private source facts establish claims.
export const REVIEW_HYPOTHESES=Object.freeze({
 security:Object.freeze(['documented response','confirmed breach','identified actor','inconclusive']),
 finance:Object.freeze(['cash recovery','capital received','operating shortfall','fraud confirmed','inconclusive']),
 personal:Object.freeze(['missed payment recorded','payment resumed','loan forgiven','fraud confirmed','inconclusive'])
});
export function reviewCategory(c){return c.borrower?'personal':c.family?'finance':'security';}
export function supportedClaim(c){
 const t=c.truth;
 if(!t)return c.conclusion||'documented response';
 if(t.kind==='security')return t.responseRecorded?'documented response':null;
 if(t.kind==='capital')return t.amount>0?'capital received':null;
 if(t.kind==='recovery')return t.before<12000&&t.after>=12000?'cash recovery':null;
 if(t.kind==='shortfall')return t.before>=0&&t.after<0?'operating shortfall':null;
 if(t.kind==='arrears')return t.missed===2?'missed payment recorded':null;
 if(t.kind==='resumed')return t.previousMissed>0&&t.amount>0?'payment resumed':null;
 return null;
}
export function evaluateReview(c,verified,claim){
 const records=[c.observation,c.response].filter(Boolean);
 const kinds=new Set(verified.map(v=>v.kind));
 const internal=records.some(r=>r.line&&kinds.has(r.kind));
 if(claim==='inconclusive')return internal?'partial':null;
 return records.length===2&&records.every(r=>kinds.has(r.kind))&&supportedClaim(c)===claim?'complete':null;
}
