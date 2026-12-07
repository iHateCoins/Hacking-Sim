// Editable starter projects, using only the ordinary visual language.
import {newProgram,literal,variable} from './visual-program.js';
import {taskBoardPackage} from './npc-software.js';
const op=(op,...args)=>({kind:'operation',op,args});
const set=(name,value)=>({kind:'set',name,value});
const field=(name,key)=>op('get',variable(name),literal(key));
const display=value=>({kind:'display',value});
const sys=(name,into,args=[])=>({kind:'system',op:name,into,args});
const heading=text=>({kind:'heading',text});
const text=text=>({kind:'text',text});
const button=text=>({kind:'button',text});
const panel=(kind,text,bind)=>({kind,text,bind});
const output=()=>({kind:'output',text:'Messages'});
const branch=(name,body)=>({kind:'if',branches:[{when:{kind:'compare',op:'eq',left:field(name,'ok'),right:literal(true)},body}],otherwise:[display(field(name,'error'))]});
export const EXAMPLES=Object.freeze({'calculator':'Example Calculator','monitor':'Example Resource Dashboard','inventory':'Example Software Inventory','taskboard':'Example Task Board'});
export function exampleProject(id){
 if(id==='taskboard')return {name:EXAMPLES[id],program:taskBoardPackage({login:'Community developer'}).program};
 const p=newProgram();
 if(id==='calculator'){
  p.inputs=[{name:'quantity',type:'number',default:3},{name:'unitCost',type:'number',default:12}];
  p.body=[set('total',op('mul',variable('quantity'),variable('unitCost'))),display(variable('total'))];
  p.interface={columns:2,components:[heading('Cost calculator'),text('Change the inputs and calculate the total.'),{kind:'input',text:'Quantity',bind:'quantity'},{kind:'input',text:'Unit cost',bind:'unitCost'},button('Calculate'),panel('value','Total','total'),output()]};
 }else if(id==='monitor'){
  p.body=[sys('resources','snapshot'),branch('snapshot',[set('data',field('snapshot','value')),set('cpu',field('data','cpu')),set('gpu',field('data','gpu')),set('memory',op('round',op('mul',op('div',field('data','ramUsed'),field('data','ramTotal')),literal(100)))),set('condition',field('data','condition')),display(literal('Resource snapshot updated.'))])];
  p.interface={columns:2,components:[heading('Resource dashboard'),text('Read this computer’s current resource allocation.'),panel('progress','CPU','cpu'),panel('progress','GPU','gpu'),panel('progress','Memory','memory'),panel('progress','Condition','condition'),button('Refresh'),output()]};
 }else if(id==='inventory'){
  p.inputs=[{name:'first',type:'number',default:1}];
  p.body=[sys('installed','inventory',[variable('first')]),branch('inventory',[set('data',field('inventory','value')),set('rows',field('data','items')),set('total',field('data','total')),set('next',field('data','next')),display(literal('Inventory updated.'))])];
  p.interface={columns:2,components:[heading('Software inventory'),text('List installed software, 24 entries per page. Use Next item as the next starting position.'),{kind:'input',text:'First item',bind:'first'},button('Read inventory'),panel('value','Total items','total'),panel('value','Next item','next'),panel('table','Installed packages','rows'),output()]};
 }else return null;
 return {name:EXAMPLES[id],program:p};
}
