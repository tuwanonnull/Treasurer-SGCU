import {getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onDocumentWritten} from 'firebase-functions/v2/firestore';
import {syncStaffAccount} from './staff-accounts.js';
if(!getApps().length)initializeApp();
const options={region:'asia-southeast1',retry:true,maxInstances:2};
async function sync(email){
 try{return await syncStaffAccount({db:getFirestore(),auth:getAuth(),email,timestamp:()=>FieldValue.serverTimestamp()});}
 catch(error){
  // Identity issues require explicit review, not a guessed account association.
  const permanent=['auth/user-not-found','application-uid-conflict','profile-email-conflict','account-email-change-needs-review','position-year-conflict','duplicate-position-source','position-without-stable-id','account-too-large-for-atomic-migration'];
  if(permanent.includes(error.code||error.message)){
   const id=encodeURIComponent(email);
   await getFirestore().collection('staffAccountMigrationIssues').doc(id).set({email,reason:error.code||error.message,updatedAt:FieldValue.serverTimestamp()});return;
  }
  throw error;
 }
}
export const syncStaffProfileAccount=onDocumentWritten({...options,document:'staffProfiles/{email}'},event=>sync(event.params.email));
export const syncStaffApplicationAccount=onDocumentWritten({...options,document:'staffApplications/{id}'},async event=>{
 const emails=new Set([event.data?.before.data()?.applicantEmail,event.data?.after.data()?.applicantEmail].filter(Boolean));
 for(const email of emails)await sync(email);
});
