// Pure GLS aliases use the existing visual expression operations, not another interpreter.
import {operationOperands} from './visual-program.js';
const aliases={
 math:{add:'add',sub:'sub',mul:'mul',div:'div',mod:'mod',sum:'sum',min:'min',max:'max',mean:'mean',round:'round'},
 text:{concat:'concat',trim:'trim',lower:'lower',upper:'upper',split:'split',join:'join',slice:'slice',replace:'replace',str:'toText',number:'toNumber',encodeJson:'encodeJson',decodeJson:'decodeJson'},
 collection:{append:'append',get:'get',length:'length',with:'with',keys:'keys',remove:'remove',merge:'merge',sort:'sort',reverse:'reverse',unique:'unique',getOr:'getOr',findIndex:'findIndex',sortBy:'sortBy',pluck:'pluck',filterBy:'filterBy',countBy:'countBy',typeOf:'typeOf'},
 ui:{} // interface layouts remain data; interactive UI calls are not implemented yet
};
export const PURE_NAMESPACES=Object.freeze(Object.fromEntries(Object.entries(aliases).map(([k,v])=>[k,Object.freeze(v)])));
const shorthand=Object.freeze({len:'length',str:'toText',number:'toNumber',typeOf:'typeOf'});
export function resolvePureInstruction(name){
 if(typeof name!=='string')return null;
 if(Object.hasOwn(shorthand,name))return shorthand[name];
 if(name.startsWith('op.')&&Object.hasOwn(operationOperands,name.slice(3)))return name.slice(3);
 const [ns,key,...rest]=name.split('.');
 if(rest.length||!Object.hasOwn(PURE_NAMESPACES,ns)||!Object.hasOwn(PURE_NAMESPACES[ns],key))return null;
 const id=PURE_NAMESPACES[ns][key];return Object.hasOwn(operationOperands,id)?id:null;
}
