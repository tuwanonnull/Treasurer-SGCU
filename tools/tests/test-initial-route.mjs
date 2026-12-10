import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync('web/js/core/app.initial-route.js','utf8');
function setup(hash='#budget-approval-request'){
 let tick,auth,click,now=0,stopped=false;const visits=[];
 const state={auth:{currentUser:{uid:'a'}},onAuthStateChanged:(_a,fn)=>{auth=fn;return ()=>{};}};
 const window={sgcuAuth:state,sgcuTourAccount:()=>({ready:false}),sgcuLoginProfileState:{isAuthenticated:true,isComplete:true,isLoading:false},sgcuTourNavigation:{navigate:page=>visits.push(page)}};
 vm.runInNewContext(source,{window,location:{hash},Date:{now:()=>now},document:{addEventListener:(_e,fn)=>{click=fn;},removeEventListener(){},getElementById:()=>null},setInterval:fn=>{tick=fn;return 1;},clearInterval:()=>{stopped=true;}});
 return {window,visits,tick:()=>tick?.(),auth:user=>auth(user),click:()=>click({target:{closest:()=>({})}}),expire:()=>{now=21000;},stopped:()=>stopped};
}
{
 const s=setup();s.tick();s.auth({uid:'a'});s.tick();assert.deepEqual(s.visits,[]);
 s.window.sgcuTourAccount=()=>({ready:true});s.tick();s.tick();assert.deepEqual(s.visits,['budget-approval-request']);assert(s.stopped());
}
for(const scenario of ['anonymous','changedAccount','userNavigation','incomplete','timeout']){
 const s=setup();s.tick();s.auth({uid:'a'});
 if(scenario==='anonymous')s.auth(null);
 if(scenario==='changedAccount')s.window.sgcuAuth.auth.currentUser={uid:'b'};
 if(scenario==='userNavigation')s.click();
 if(scenario==='incomplete')s.window.sgcuLoginProfileState.isComplete=false;
 if(scenario==='timeout')s.expire();
 s.window.sgcuTourAccount=()=>({ready:true});s.tick();assert.deepEqual(s.visits,[],scenario);assert(s.stopped(),scenario);
}
const publicRoute=setup('#news');publicRoute.tick();assert.deepEqual(publicRoute.visits,[]);
console.log('Initial route: delayed readiness, single guarded restore, anonymous/account change/user navigation/incomplete/timeout cancellation, public route passed');
