// Conservative English sentence heuristic: wait for whitespace after punctuation.
export function sentenceBoundary(text,channel,maxSentences){
 const target=maxSentences??(channel==='Public Consensus comment'||channel==='Personal planner note'?1:2);
 let count=0,start=0;
 for(const match of text.matchAll(/[.!?]+["'”’)]*(?=\s)/gu)){
  const end=match.index+match[0].length;
  const part=text.slice(start,end).trim();
  if(/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e)|\b[A-Z])\.$/i.test(part))continue;
  if(part.split(/\s+/).filter(Boolean).length<3)continue;
  count++;start=end;
  if(count>=target&&text.slice(0,end).trim().split(/\s+/).length>=6)return end;
 }
 return null;
}
export function matchingPrefix(cached,prompt,limit){
 let n=0;while(n<Math.min(cached.length,prompt.length-1,limit)&&cached[n]===prompt[n])n++;
 return n;
}
