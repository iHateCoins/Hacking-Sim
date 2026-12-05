// The simulation supplies facts; sampling varies phrasing only in intention, not by guarantee.
const profiles={
 liquid:{temp:0.1,top_k:50,top_p:1,penalty_repeat:1.05},
 deterministic:{temp:0,top_k:1,top_p:1,penalty_repeat:1.1},
 precise:{temp:0.25,top_k:20,top_p:0.9,penalty_repeat:1.1},
 restrained:{temp:0.45,top_k:20,top_p:0.9,penalty_repeat:1.1},
 balanced:{temp:0.65,top_k:40,top_p:0.92,penalty_repeat:1.1},
 creative:{temp:0.85,top_k:50,top_p:0.95,penalty_repeat:1.1}
};
export function samplingFor(mode){
 if(!Object.hasOwn(profiles,mode))throw Error('Unknown response variation mode');
 return {...profiles[mode]};
}
