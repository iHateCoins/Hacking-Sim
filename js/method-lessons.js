// Optional local curriculum. The existing compiler, library loader, visual
// projects and runtime remain authoritative. No lesson executes automatically.
import {exampleProject} from './program-examples.js';
import {exportGLS} from './gls-export.js';
const lesson=(id,title,summary,source,exercise,extra={})=>Object.freeze({id,title,summary,source,exercise,...extra});
export const METHOD_LESSONS=Object.freeze([
 lesson('hello','01 — Your first program','Print a value. Run a test and read the output.','print("Hello, Prestige OS!")','Change the message and run it again.'),
 lesson('variables','02 — Variables and arithmetic','Store numbers and calculate a result.','quantity = 3\nprice = 12\ntotal = quantity * price\nprint(total)','Change quantity and price. Predict the total before running.'),
 lesson('conditions','03 — Decisions','Compare a value and choose a branch.','budget = 40\nif budget >= 25 then\n    print("Within budget")\nelse\n    print("Save more")\nend if','Try a budget of 20.'),
 lesson('lists','04 — Lists and loops','Visit each list item and maintain a running total.','costs = [5, 12, 8]\ntotal = 0\nfor cost in costs\n    total = total + cost\nend for\nprint(total)','Add another cost. List positions start at one.'),
 lesson('functions','05 — Functions','Return a reusable calculation.','function double(n)\n    return n * 2\nend function\nanswer = double(21)\nprint(answer)','Create a function that triples a number.'),
 lesson('input','06 — Input and output','Interactive programs can ask for text.','name = input("Name?")\nprint("Hello " + name)','Respond in the Studio prompt. Scheduled programs cannot wait for interactive input.'),
 lesson('files','07 — File operations','Read a permitted local text file; check the structured result.','result = fs.cat("~/README.txt", 1)\nif result.ok == true then\n    print(result.value.text)\nelse\n    print(result.error)\nend if','Try a missing file.'),
 lesson('utility','08 — A useful utility','Inspect your own computer’s resource snapshot.','result = system.resources()\nif result.ok == true then\n    print(result.value.host)\n    print(result.value.ramUsed)\nelse\n    print(result.error)\nend if','Compare the displayed memory with Resource Monitor.'),
 lesson('interface','09 — Graphical applications','The Calculator example combines launch inputs, logic and a data-only interface.','','Switch to visual mode and inspect its inputs and interface. Build an app, then open it in Program Manager and change its inputs.',{example:'calculator'}),
 lesson('libraries','10 — Reusable libraries','Save the following function-only project as Lesson Math.mlib.','','Use Save library, then create a new project with import "Lesson Math.mlib", answer = twice(8), and print(answer) on separate lines. The executable links a bounded copy of imported functions.',{library:true,source:'function twice(n)\n    return n * 2\nend function'}),
 lesson('automation','11 — Scheduling','Read your own system time without interactive input.','result = time.clock()\nif result.ok == true then\n    print(result.value.date)\n    print(result.value.time)\nelse\n    print(result.error)\nend if','Build the app. In Program Manager select its executable, choose Run once after delay, enter 5 minutes and add the schedule. Inspect the run and remove the schedule when finished.'),
 lesson('publishing','12 — Packaging and publishing','Build a reusable app. Start with the resource dashboard example.','','Build app creates a .pex. Test it in Program Manager. Open Software Center > Community, select your owned executable, enter a release description and optionally publish editable source. Confirm only when ready and connected. Releases are free and immutable. Verify the published revision and dependencies before distributing.',{example:'monitor'}),
 lesson('filters','13 — Terminal filters','Turn a list into a labelled report. Terminal fills the text input stdin with the previous command’s output. Each print adds one line.', 'if stdin != "" then\n    for row in text.split(stdin, "\\n")\n        print(prefix + text.upper(text.trim(row)))\n    end for\nend if','Open this lesson in MAD Studio and choose Build app. Run the commands below in Terminal. Try changing text.upper to text.lower, then choose Rebuild app and use commands update with the same name and path.'),
 lesson('deskbrief','14 - Police desk digest','Sort open police requests by whether a response time is on file. Filed requests drop out.',"if stdin != \"\" then\n    for row in text.split(stdin, \"\\n\")\n        if text.replace(row, \"  Open $55  due \", \"\") != row then\n            brief = text.replace(row, \"  Open $55  due \", \" | Due \")\n            brief = text.replace(brief, \"  reported \", \" | Reported \")\n            if text.replace(row, \"  response none  \", \"\") != row then\n                print(\"NO RESPONSE | \" + text.replace(brief, \"  response none  \", \" | \"))\n            else\n                print(\"TIMED | \" + text.replace(brief, \"  response \", \" | Response \"))\n            end if\n        end if\n    end for\nend if",'Run a test on the sample docket, then choose Build app. Install the filter in Terminal. Try renaming TIMED to CHECK TIMES in the source. Rebuild the app, update your command and compare the next digest. An empty docket produces no rows.')
]);
export function methodLesson(id){return METHOD_LESSONS.find(x=>x.id===id)||null;}
export function lessonProject(id){
 const l=methodLesson(id);if(!l)return null;
 if(id==='deskbrief')return {name:'DeskBrief',source:l.source,metadata:{inputs:[{name:'stdin',type:'string',default:[
  'EV-21  Open $55  due Friday  reported Monday  response Tuesday  Market',
  'EV-22  Filed EV-5  $55  Desk only  reported Monday  response none  Station',
  'EV-23  Open $55  due Friday  reported Tuesday  response none  Library'
 ].join('\n')}]}};
 if(id==='filters')return {name:'TagLines',source:l.source,metadata:{inputs:[{name:'stdin',type:'string',default:'coffee\ntea'},{name:'prefix',type:'string',default:'- '}]}};
 if(l.example){const p=exampleProject(l.example),out=p&&exportGLS(p.program);if(!out?.ok)return null;return {name:'Lesson '+l.title.slice(5),source:out.source,metadata:out.metadata};}
 return {name:l.library?'Lesson Math':'Lesson '+l.title.slice(5),source:l.source,metadata:{}};
}
// Preserve exact compiler/runtime diagnostics; hints never replace the reason.
export function methodErrorHint(message){
 const s=String(message||'');
 if(/argument count|arguments|parameter/i.test(s))return 'Check the function or instruction signature in the Method reference.';
 if(/unknown instruction|unknown function|unknown operation/i.test(s))return 'Check spelling and the namespace in the Method reference.';
 if(/expected|unexpected|unterminated|missing.*end/i.test(s))return 'Check delimiters, quoted text and matching end statements near the reported line.';
 if(/undefined|unknown variable|not defined/i.test(s))return 'Assign the variable before reading it and check its spelling.';
 if(/division by zero|divide by zero|non.?finite|number required/i.test(s))return 'Check numeric inputs and guard against zero divisors.';
 if(/memory|ram/i.test(s))return 'Close unused applications or reduce the program’s resource requirements.';
 if(/interactive input/i.test(s))return 'Use declared launch inputs instead of interactive prompts for unattended runs.';
 if(/limit|oversized/i.test(s))return 'Reduce loop work, data size or nesting. Runtime limits protect system resources.';
 if(/permission|unavailable|not found/i.test(s))return 'Check the current session and required file or resource.';
 return 'Review the reported line or execution path; the Method reference and debugger can help.';
}
