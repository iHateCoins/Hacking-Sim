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
  const l=g.s.living||{},done=(g.s.jobs?.done||0)>0||g.s.investigations?.books?.income>0;
  const article={connect:'networking',rent:'property',review:'getting-started',invitation:'getting-started','first-job':'contracts',assignment:'contracts',reconnect:'networking','restore-power':'property','restore-service':'property',independent:'independent-operator',ended:'getting-started'};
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
  if(done)return result('independent','Your first paid work is complete. Check City Directory for private inquiries and police requests, or read the anonymous invitation for contract work.');
  if(g.s.rentReview?.accepted!=null&&g.clock.min<g.s.rentReview.until)return result('review','Read the rent extracts in Mail. File your finding at citydirectory.net/inquiries or type "help inquiries".');
  if(!g.livingWorkReady())return result('invitation','Visit citydirectory.net/inquiries for private work or type "inquiries". For Accomplice contracts, read the anonymous invitation in Mail and choose an alias.');
  if(g.s.jobs?.active?.length)return result('assignment','Review your active contract in Contracts. Use tutorial <contract number> for contextual help.');
  return result('first-job','Open Contracts and choose a beginner assignment. Review the objective and requirements before accepting.');
}
