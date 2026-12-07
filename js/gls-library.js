// Pure GLS aliases use the existing visual expression operations, not another interpreter.
import {operationOperands,operations,comparisons,LIMITS} from './visual-program.js';
import {SYSTEM_INSTRUCTIONS,SYSTEM_NAMESPACES} from './program-library.js';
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

// Generated from the actual parser/runtime catalogue. Kept in the offline shell.
export function glsReference(){
 const sections=[
 'METHOD — LANGUAGE REFERENCE',
 'Programs run only in Prestige OS. Text and visual projects compile to one bounded representation. No native scripts or external APIs.',
 'SYNTAX\n// comment or # comment\nname = "Prestige OS"\nitems = [1, 2, 3]\nrecord = {name: "Report", count: 3}\nprint(record.name)\nprint(items[1])\n\nif len(items) > 1 then\n    print("Several items")\nelseif len(items) == 1 then\n    print("One")\nelse\n    print("Empty")\nend if\n\nfor item in items\n    print(item)\nend for\nrepeat 3\n    print("Tick")\nend repeat\nwhile false\n    break\nend while',
 'FUNCTIONS AND ERRORS\nfunction double(n)\n    return n * 2\nend function\nprint(double(21))\ntry\n    raise("Example error")\ncatch error\n    print(error.message)\nend try\n\nanswer = input("Name?")\nprint("Hello " + answer)\nwait(5)\nInput waits without CPU, holds RAM, and fails on unattended launches. Wait uses game minutes. Stop and engine limits cannot be caught.',
 'SYSTEM OPERATIONS\nSystem calls are direct assignments, e.g. result = system.identity(). Read result.ok, result.value and result.error. List and text positions are one-based. A failed system operation returns a structured result; check it explicitly. Remote sessions expose a restricted subset.',
 'LIBRARIES AND PACKAGES\nSave functions as a .mlib file in Projects; import "Math.mlib" at top level. Imports link a bounded snapshot into the executable. Library functions use a flat namespace. .meth is editable text, .mad is visual source, .pex is a compiled virtual executable. GUI and launch input definitions are stored as project metadata. Build app in MAD Studio; run path.pex name=value in Terminal. Use commands install mytool path.pex to install a private command; commands update mytool path.pex upgrades it; package path.pex inspects revision and dependencies. Required applications must be stored under their package names in the current user’s Applications folder. Downloads use release IDs, so rename or copy to the required name when needed.',
 'DEBUGGING\nUse Check syntax, Debug, Step, Pause and Stop in MAD Studio. Set a source-line breakpoint on an executable line. Edits clear source breakpoints. Use programs output ID and programs respond ID text for terminal runs.',
 'PURE FUNCTIONS\n'+Object.entries(PURE_NAMESPACES).flatMap(([ns,entries])=>Object.entries(entries).map(([name,id])=>ns+'.'+name+'('+operationOperands[id].join(', ')+') — '+operations[id])).join('\n')+'\nShorthand: len(value), str(value), number(text), typeOf(value).\nAll operations are also available as op.<operation>(...).',
 'ALL PURE OPERATIONS\n'+Object.entries(operationOperands).map(([id,operands])=>'op.'+id+'('+operands.join(', ')+') — '+operations[id]).join('\n'),
 'COMPARISONS\n'+Object.entries(comparisons).map(([id,label])=>'condition.'+id+'(left, right) — '+label).join('\n')+'\nLogical expressions: and, or, not. Canonical forms: condition.all(...), condition.any(...), condition.not(condition). Conditions may be stored as booleans.',
 'SYSTEM INSTRUCTION CATALOGUE\n'+Object.entries(SYSTEM_NAMESPACES).flatMap(([ns,entries])=>Object.entries(entries).map(([name,id])=>{const s=SYSTEM_INSTRUCTIONS[id];return ns+'.'+name+'('+s.args.map(([label])=>label).join(', ')+')\n  '+s.description+'\n  Result value: '+s.fields;})).join('\n\n'),
 'ENGINE LIMITS\n'+Object.entries(LIMITS).map(([key,value])=>key+': '+value).join('\n')
 ];
 return sections.join('\n\n');
}

// Practical visual guidance, shared by MAD Studio and Software Depot.
export function madReference(){return [
 'MAD STUDIO — QUICK START',
 'Open Example projects, choose a project and select Load example. Run test, inspect the output, then edit and save your own .mad project. Text mode uses Method; both modes share one runtime.',
 'Use Resource Monitor to inspect CPU, GPU, RAM and network use. Read computer resources returns a snapshot; Example Resource Dashboard demonstrates how to present it.',
 'Create text file or Append text to file can produce reports on writable paths. Check the instruction result before proceeding.',
 'Build an application interface, bind a value or table component to a variable, and use a button to run the program. Example Software Inventory demonstrates a paginated table.',
 'Use Program Manager for saved schedules. List scheduled applications reads status and launch counts; Read system time supplies timestamps.',
 'Read own protection status and Read own security audit provide local settings and summary counts for maintenance checklists.',
 'Build an app to create a .pex executable. Open it in Program Manager or use Terminal. Use the Method reference for the full generated instruction catalogue.'
 ].join('\n\n');}
