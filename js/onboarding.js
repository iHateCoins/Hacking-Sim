// Optional guidance based on ordinary fictional game state.
// No rewards, access gates, world mutations or private target information.
export function guidanceMode(g){return g.s.onboarding?.mode==='off'?'off':'on';}
export function setGuidanceMode(g,action){
  if(!['skip','resume','reset'].includes(action))return false;
  if(action==='reset')delete g.s.onboarding;
  else g.s.onboarding={mode:action==='skip'?'off':'on'};
  return true;
}
export function introGuidance(g){
  const l=g.s.living||{},done=(g.s.jobs?.done||0)>0;
  const article={connect:'networking',rent:'property',invitation:'getting-started','first-job':'contracts',assignment:'contracts',reconnect:'networking','restore-power':'property','restore-service':'property',independent:'independent-operator',ended:'getting-started'};
  const result=(stage,text)=>({stage,text,article:article[stage],complete:done,automatic:!done&&!g.s.busted&&guidanceMode(g)==='on'});
  if(g.s.busted)return result('ended','This profile has ended. Start > Log out to create another profile.');
  if(!g.livingOnline()){
    if(l.housing==='street')return result('connect','Connect to coffee shop Wi-Fi using the taskbar wireless icon. It provides rentals, personal banking and mail.');
    if(l.utility?.suspended)return result('restore-power','Electricity is suspended. Use restricted coffee shop access to settle your utility account.');
    return result('reconnect','Open the wireless tray or Living & Network to check your available connections.');
  }
  if(g.livingRestricted()){
    if(l.housing==='street')return result('rent','Open Browser and visit rentals.prestige to choose an available garage. Check its move-in price and daily rent.');
    return result('restore-service','Coffee shop access is restricted. Check Living & Network, your utility account and Mail to restore full service.');
  }
  if(!g.livingWorkReady())return result('invitation','Read the anonymous invitation in Mail, visit its address in Browser and choose an alias before accepting work.');
  if(done)return result('independent','You have completed your first contract. Explore Contracts, hardware, housing and other opportunities at your own pace.');
  if(g.s.jobs?.active?.length)return result('assignment','Review your active contract in Contracts. Use tutorial <contract number> for contextual help.');
  return result('first-job','Open Contracts and choose a beginner assignment. Review the objective and requirements before accepting.');
}
