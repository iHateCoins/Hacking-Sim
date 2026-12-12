// Compile all shipped examples using the real Method compiler.
import assert from 'node:assert/strict';
import {METHOD_LESSONS,lessonProject,methodErrorHint} from '../js/method-lessons.js';
import {compileGLS} from '../js/gls-compiler.js';
import {writeGLSProject,readGLSProject} from '../js/gls-export.js';
import {runProgram} from '../js/visual-program.js';
import {resolve,submit,POS_WIKI_HOST} from '../js/web.js';
import {Game} from '../js/game.js';
assert.equal(METHOD_LESSONS.length,13);
const g=Game.newGame('lessoncheck','m27-c');g.saveDisabled=true;
for(const l of METHOD_LESSONS){
 const draft=lessonProject(l.id);assert(draft,l.id);
 const compiled=compileGLS(draft.source,draft.metadata);assert(compiled.ok,l.id+': '+compiled.error);
 const encoded=writeGLSProject(draft.source,draft.metadata);assert(encoded.ok,l.id);
 assert(readGLSProject(encoded.text).ok,l.id);
 const page=resolve(g,POS_WIKI_HOST+'/lesson/'+l.id);assert(page.ok&&page.local&&page.body.includes('Open editable lesson'));
 assert.equal(submit(g,POS_WIKI_HOST,'wiki-lesson',{id:l.id}).openLesson,l.id);
}
assert.equal(lessonProject('invalid'),null);assert.equal(submit(g,POS_WIKI_HOST,'wiki-lesson',{id:'invalid'}).openLesson,undefined);
for(const [id,expected] of [['hello','Hello, Prestige OS!'],['variables','36'],['conditions','Within budget'],['lists','25'],['functions','42']]){
 const draft=lessonProject(id),compiled=compileGLS(draft.source,draft.metadata);
 const result=runProgram(compiled.program);assert(result.ok,id+': '+result.error);assert.equal(String(result.output[0]),expected,id);
}
const lib=lessonProject('libraries'),file=writeGLSProject(lib.source,lib.metadata);assert(file.ok);
const linked=compileGLS('import "Lesson Math.mlib"\nanswer = twice(8)\nprint(answer)',{},{loadLibrary:name=>name==='Lesson Math.mlib'?file.text:null});
assert(linked.ok,linked.error);assert.equal(String(runProgram(linked.program).output[0]),'16');
const gui=compileGLS(lessonProject('interface').source,lessonProject('interface').metadata);assert(gui.ok&&gui.program.interface&&gui.program.inputs.length===2);
assert.match(methodErrorHint('Incorrect argument count for fs.cat.'),/signature/);
assert.match(methodErrorHint('Insufficient available memory'),/Close unused/);
console.log('M27 C: thirteen Method lessons compile and round-trip; pure output, library import, interface, offline launch and error hints verified');
