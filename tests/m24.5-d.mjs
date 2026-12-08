import assert from 'node:assert/strict';
import {evaluateReview,supportedClaim,REVIEW_HYPOTHESES} from '../js/review-truth.js';
const observation={kind:'accounting',line:'record'},response={kind:'public report'};
for(const [truth,claim] of [[{kind:'recovery',before:1000,after:13000},'cash recovery'],[{kind:'shortfall',before:500,after:-100},'operating shortfall'],[{kind:'capital',amount:200},'capital received'],[{kind:'resumed',previousMissed:2,amount:100},'payment resumed']]){
 const c={truth,observation,response};
 assert.equal(supportedClaim(c),claim);
 assert.equal(evaluateReview(c,[observation,response],claim),'complete');
 assert.equal(evaluateReview(c,[observation],claim),null);
 assert.equal(evaluateReview(c,[response,response],claim),null);
 assert.equal(evaluateReview(c,[observation,response],'fraud confirmed'),null);
 assert.equal(evaluateReview(c,[observation],'inconclusive'),'partial');
 assert.equal(evaluateReview(c,[response],'inconclusive'),null);
}
assert(REVIEW_HYPOTHESES.finance.includes('operating shortfall'));
console.log('Evidence-dependent claim evaluation checks passed');

assert.deepEqual(REVIEW_HYPOTHESES.security,['documented response','inconclusive']);
assert(!Object.values(REVIEW_HYPOTHESES).flat().some(x=>['fraud confirmed','loan forgiven','identified actor','confirmed breach'].includes(x)));
