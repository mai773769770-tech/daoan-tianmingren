import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const g={};g.globalThis=g;vm.createContext(g);
for(const name of ['assessment-data','assessment-core'])vm.runInContext(fs.readFileSync('platform-v2/'+name+'.js','utf8'),g);
const C=g.DaoanAssessmentCore,S=C.schema;
assert.equal(Object.values(S.weights).reduce((a,b)=>a+b),100);
assert.equal(S.chapters.reduce((n,c)=>n+c.weight,0),100);
assert.equal(S.dimensions.reduce((n,d)=>n+d.weight,0),100);
assert.equal(S.weights.ai,40);assert.equal(S.weights.teacher,30);assert.equal(S.weights.industry,15);assert.equal(S.weights.self,15);
function review(id,role,ratio){return {version:S.version,status:'submitted',reflection:'个人核对与改进反思',items:Object.fromEntries(C.itemsFor(id,role).map(i=>[i.id,{score:i.max*ratio,evidence:'作品第2页或过程原答'}]))};}
for(const ch of S.chapters){
 assert.equal(ch.items.reduce((n,i)=>n+i.max,0),100);
 assert.equal(C.itemsFor(ch.id,'ai').reduce((n,i)=>n+i.max,0),40);
 assert.equal(C.itemsFor(ch.id,'teacher').reduce((n,i)=>n+i.max,0),60);
}
const record={version:S.version,chapterId:1,reviews:{ai:review(1,'ai',.8),teacher:review(1,'teacher',.9),industry:review(1,'industry',.7),self:review(1,'self',1)}};
assert.equal(C.chapterResult(1,record).display,84.5);
record.reviews.industry.items['c1-01'].score=null;assert.equal(C.chapterResult(1,record).total,null);
record.reviews.industry.items['c1-01'].score=0;assert(Math.abs(C.chapterResult(1,record).roles.industry.value-56)<1e-9);
// Manual seats (self/teacher/industry) allow empty evidence; AI seat STILL requires non-empty evidence!
delete record.reviews.industry.items['c1-01'].evidence;assert(Math.abs(C.chapterResult(1,record).roles.industry.value-56)<1e-9);
assert(C.chapterResult(1,record).total!=null);
const aiNoEv=structuredClone(record);aiNoEv.reviews.ai.items['c1-06'].evidence='';assert.equal(C.chapterResult(1,aiNoEv).total,null);
assert.throws(()=>C.validateReview(1,'ai',aiNoEv.reviews.ai));
const selfNoEv={version:S.version,status:'submitted',reflection:'',items:Object.fromEntries(C.itemsFor(1,'self').map(i=>[i.id,{score:i.max*0.75,evidence:''}]))};
assert.equal(C.validateReview(1,'self',selfNoEv),true);
assert.equal(C.roleResult(1,'self',selfNoEv).display,75);
const teacherNoEv={version:S.version,status:'draft',reflection:'',items:{'c1-01':{score:6,evidence:''},'c1-02':{score:5.7,evidence:''}}};
assert.equal(C.validateReview(1,'teacher',teacherNoEv),true);
assert.equal(C.roleResult(1,'teacher',{...review(1,'teacher',1),version:'old'}).value,null);
assert.equal(C.roleResult(1,'teacher',{...review(1,'teacher',1),status:'draft'}).value,null);
const full=S.chapters.map(c=>({version:S.version,chapterId:c.id,reviews:Object.fromEntries(C.roles.map(r=>[r,review(c.id,r,.8)]))}));
const profile=C.profile(full);
assert.equal(profile.courseDisplay,80);assert.equal(profile.indexDisplay,80);assert.equal(profile.coverage,100);
assert(profile.dimensions.every(d=>d.display===80));
full[5].reviews.ai.items['c6-09'].score=null;
const pending=C.profile(full);assert.equal(pending.course,null);assert.equal(pending.dimensions.find(d=>d.id==='values').value,null);
assert.equal(pending.coverage,80);
// Single-chapter partial seat (e.g. AI-only 40% or teacher-only 30%) lights up effective portrait immediately without counting missing seats as 0!
const singleAiOnly=[{version:S.version,chapterId:1,reviews:{ai:review(1,'ai',.85)}}];
const pSingle=C.profile(singleAiOnly);
assert.equal(pSingle.course,null);
assert.equal(pSingle.effectiveCourseDisplay,85);
assert.equal(pSingle.activeChapters,1);
assert.equal(pSingle.dimensions.find(d=>d.id==='knowledge').effectiveDisplay,85);
assert.equal(pSingle.dimensions.find(d=>d.id==='engineering').effectiveDisplay,85);
assert.equal(pSingle.dimensions.find(d=>d.id==='digital').effectiveDisplay,85);
assert.equal(pSingle.dimensions.find(d=>d.id==='values').effectiveValue,null);
assert.equal(pSingle.effectiveIndexDisplay,85);
// Adding teacher seat (90%) on Ch1 normalizes by active seat weights (AI 40%, Teacher 30%) and lights up all 4 dimensions!
const singleAiAndTeacher=[{version:S.version,chapterId:1,reviews:{ai:review(1,'ai',.8),teacher:review(1,'teacher',.9)}}];
const pTwo=C.profile(singleAiAndTeacher);
assert.equal(pTwo.chapters[0].effectiveDisplay,84.3);
assert.equal(pTwo.dimensions.find(d=>d.id==='values').effectiveDisplay,90);
assert(pTwo.dimensions.every(d=>d.effectiveValue!=null));
// Exact HALF_UP rounding contract (Ch2 AI 0.7+7.4+2.8+1.2 = 12.1/40 = 30.25 -> 30.3, zero Py/JS drift)
const ch2AiItems=C.itemsFor(2,'ai');
const ch2HalfUp=C.chapterResult(2,{version:S.version,chapterId:2,reviews:{ai:{version:S.version,status:'submitted',items:{
  [ch2AiItems[0].id]:{score:0.7,evidence:'e1'},
  [ch2AiItems[1].id]:{score:7.4,evidence:'e2'},
  [ch2AiItems[2].id]:{score:2.8,evidence:'e3'},
  [ch2AiItems[3].id]:{score:1.2,evidence:'e4'}
}}}});
assert.equal(ch2HalfUp.roles.ai.display,30.3);
assert.equal(ch2HalfUp.roles.ai.observedDisplay,30.3);
assert.equal(ch2HalfUp.effectiveDisplay,30.3);
const invalid=review(1,'self',1);invalid.items['c1-01'].score=13;assert.throws(()=>C.validateReview(1,'self',invalid));
assert.throws(()=>C.validateReview(1,'peer',{}));
const self=review(1,'self',1);self.items['c1-01'].score=null;assert.throws(()=>C.validateReview(1,'self',self));
// Codex R1 P1-1 & P2-4: ALL manual seats (self/teacher/industry) require complete valid scores on submitted (0 allowed, evidence optional); partial draft allowed; AI strictly rejects non-string/backtick-only evidence.
for (const seat of ['self', 'teacher', 'industry']) {
  const workItems = C.itemsFor(1, seat);
  assert.throws(() => C.validateReview(1, seat, { version: S.version, status: 'submitted', items: {}, reflection: '' }));
  const missingOne = Object.fromEntries(workItems.slice(0, -1).map(i => [i.id, { score: i.max * 0.5, evidence: '' }]));
  assert.throws(() => C.validateReview(1, seat, { version: S.version, status: 'submitted', items: missingOne, reflection: '' }));
  const overMax = Object.fromEntries(workItems.map((i, idx) => [i.id, { score: idx === 0 ? i.max + 0.1 : i.max, evidence: '' }]));
  assert.throws(() => C.validateReview(1, seat, { version: S.version, status: 'submitted', items: overMax, reflection: '' }));
  assert.equal(C.validateReview(1, seat, { version: S.version, status: 'draft', items: { [workItems[0].id]: { score: 2, evidence: '' } }, reflection: '' }), true);
  const fullWithZero = Object.fromEntries(workItems.map((i, idx) => [i.id, { score: idx === 0 ? 0 : i.max, evidence: '' }]));
  assert.equal(C.validateReview(1, seat, { version: S.version, status: 'submitted', items: fullWithZero, reflection: '' }), true);
  assert.equal(C.roleResult(1, seat, { version: S.version, status: 'submitted', items: fullWithZero }).evaluated, workItems.length);
}
for (const badEv of [123, true, { a: 1 }, ['x'], '', '   ', '```', ' ` `` ` ']) {
  assert.equal(C.hasRequiredEvidence('ai', { score: 8, evidence: badEv }), false);
  const aiBad = { version: S.version, status: 'submitted', items: Object.fromEntries(C.itemsFor(1, 'ai').map(i => [i.id, { score: i.max, evidence: badEv }])) };
  assert.throws(() => C.validateReview(1, 'ai', aiBad));
  assert.equal(C.roleResult(1, 'ai', aiBad).evaluated, 0);
  assert.equal(C.roleResult(1, 'ai', aiBad).value, null);
}
assert.equal(C.hasRequiredEvidence('ai', { score: 8, evidence: '引用作品第2页图表' }), true);
assert.equal(C.hasRequiredEvidence('teacher', { score: 8, evidence: '' }), true);
assert.equal(C.level(89.999),'B');assert.equal(C.level(null),'待评');
console.log('PASS customer weights, six 60/40 rubrics, missing vs zero, versions, four-dimension formulas, six-chapter coverage, self lock prerequisites.');

const memory=new Map();
g.window=g;g.Blob=Blob;g.Event=Event;g.dispatchEvent=()=>{};
g.localStorage={get length(){return memory.size},key:i=>[...memory.keys()][i],getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
g.DAOAN_DATA={course:{id:'course'},student:{accountId:'stu_a'}};
g.__DAOAN_AUTH__={mode:'student',studentSession:{account:'a',classId:'c1'}};
vm.runInContext(fs.readFileSync('platform-v2/assessment-store.js','utf8'),g);
const Store=g.DaoanAssessmentStore,scope={courseId:'course',classId:'c1',studentId:'stu_a',chapterId:1,submissionId:'immutable-1'};
Store.create(scope);Store.save(scope,'self',review(1,'self',.8));
assert.throws(()=>Store.save(scope,'self',review(1,'self',1)),/锁定/);
assert.throws(()=>Store.save(scope,'teacher',review(1,'teacher',1)));
assert.throws(()=>Store.create({...scope,studentId:'stu_other'}));
g.__DAOAN_TEACHER_SESSION__={role:'teacher',account:'teacher-a'};
Store.save(scope,'teacher',review(1,'teacher',1));
assert.equal(Store.read(scope).reviews.self.items['c1-01'].score,9.600000000000001);
assert.throws(()=>Store.save(scope,'industry',review(1,'industry',1)));
g.__DAOAN_TEACHER_SESSION__={role:'mentor',account:'industry-b'};
Store.save(scope,'industry',review(1,'industry',.6));
assert.equal(Store.read(scope).reviews.teacher.items['c1-01'].score,12);
g.DaoanReview={active:true};assert.throws(()=>Store.create({...scope,submissionId:'review'}));
assert.equal(memory.size,1);
console.log('PASS persistent self lock, role enforcement, seat preservation and review isolation.');
