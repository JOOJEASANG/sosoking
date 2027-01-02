import {createHash} from 'node:crypto';
import {channelRightsRulesUpgrade} from './flix-channel-rights-rules-upgrade.mjs';
import {autoWithdrawalRulesUpgrade} from './flix-auto-withdrawal-rules-upgrade.mjs';
import {manualConsentRulesUpgrade} from './flix-manual-consent-rules-upgrade.mjs';
import {adminAlertRulesUpgrade} from './flix-admin-alert-rules-upgrade.mjs';
import {operatorVideosRulesUpgrade} from './flix-operator-videos-rules-upgrade.mjs';
import {channelConsentRulesUpgrade} from './flix-channel-consent-rules-upgrade.mjs';
import {feedbackTemplateRulesUpgrade} from './flix-feedback-template-rules-upgrade.mjs';
import {requestDeleteRulesUpgrade} from './flix-request-delete-rules-upgrade.mjs';
import {launchRulesUpgrade} from './flix-launch-rules-upgrade.mjs';import fs from 'node:fs';import {pathToFileURL} from 'node:url';
const normalize=s=>s.replace(/\r\n/g,'\n').trimEnd();
const accountConsentOwner="   allow update: if ownsConsentChannel() && consentFields() && resource.data.uid == request.auth.uid\n";
const channelConsentOwner="   // A channel-only decision has no account; its verified owner may continue it from the studio.\n   allow update: if ownsConsentChannel() && consentFields() && resource.data.uid in [request.auth.uid, 'channel:' + channelId]\n";
export const beforeConsentHandover=rules=>rules.replace(channelConsentOwner,()=>accountConsentOwner);
const looseAuthorDelete="   allow delete: if flixAdmin() || (verifiedGoogle() && resource.data.uid == request.auth.uid);\n";
const pairedAuthorDelete="   // Authorship leaves only together with the question, so a published question always has a known author.\n   allow delete: if flixAdmin() || (verifiedGoogle() && resource.data.uid == request.auth.uid\n    && !existsAfter(/databases/$(database)/documents/flixQuestions/$(id)));\n";
export const beforePairedAuthorDelete=rules=>rules.replace(pairedAuthorDelete,()=>looseAuthorDelete);
const read=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8');
export const beforeFiveParts=rules=>rules.replace(read('./flix-ratings.rules'),()=>read('./flix-three-part-ratings-rules.txt'));
export const beforeRatingParts=rules=>beforeFiveParts(rules).replace(read('./flix-three-part-ratings-rules.txt'),()=>read('./flix-previous-ratings-rules.txt'));
const castKey="'answer1','answer2','cast','photos','state'",castRule="     && studioText(d.get('cast',''),620)\n     && d.get('photos',0) is int && d.get('photos',0) >= 0 && d.get('photos',0) <= 6\n";
const castPhotos=()=>read('./flix-cast-photos.rules'),hasCast=rules=>[castKey,castRule,castPhotos()].every(part=>rules.split(part).length===2);
export const beforeCast=rules=>hasCast(rules)?rules.replace(castKey,()=>"'answer1','answer2','state'").replace(castRule,()=>'').replace(castPhotos(),()=>''):rules;
// The link of a confirmation mail applies again in place of the waiting application, which nobody has decided yet.
const claimRetry="(resource == null || (resource.data.state in ['declined','pending'] && request.time >= resource.data.updatedAt + duration.value(30,'s')));\n   allow update: if flixAdmin() && resource.data.state == 'pending'\n";
export const beforeClaimRetry=rules=>rules.replace(claimRetry,()=>claimRetry.replace("in ['declined','pending']","== 'declined'"));
export function checkRules(proposed,live){const p=normalize(proposed),l=normalize(live);if(p===l)return 'unchanged';
 // Answers through the mailed link: remove exactly this section, then verify the earlier baselines.
 const invites=read('./flix-creator-invites.rules');
 if(invites&&p.split(invites).length===2){checkRules(p.replace(invites,()=>''),l.replace(invites,()=>''));return 'apply';}
 // Applying again while waiting: undo exactly this change, then verify the earlier baselines.
 if(p.split(claimRetry).length===2){checkRules(beforeClaimRetry(p),beforeClaimRetry(l));return 'apply';}
 // Characters in work introductions: undo exactly this change, then verify the earlier baselines.
 if(hasCast(p)){checkRules(beforeCast(p),beforeCast(l));return 'apply';}
 // Story and visual ratings: undo exactly this section, then verify the earlier baselines.
 if(p.split(read('./flix-ratings.rules')).length===2){checkRules(beforeFiveParts(p),beforeFiveParts(l));return 'apply';}
 // Ratings by part: undo exactly this section, then verify the earlier baselines.
 if(p.split(read('./flix-three-part-ratings-rules.txt')).length===2){checkRules(beforeRatingParts(p),beforeRatingParts(l));return 'apply';}
 // Works that creators register themselves: remove exactly this section, then verify the earlier baselines.
 const own=fs.readFileSync(new URL('./flix-creator-works.rules',import.meta.url),'utf8');
 if(own&&p.split(own).length===2){checkRules(p.replace(own,()=>''),l.replace(own,()=>''));return 'apply';}
 // Creator replies found on YouTube: remove exactly this section, then verify the earlier baselines.
 const replies=fs.readFileSync(new URL('./flix-creator-replies.rules',import.meta.url),'utf8');
 if(replies&&p.split(replies).length===2){checkRules(p.replace(replies,()=>''),l.replace(replies,()=>''));return 'apply';}
 // Creator tools (YouTube visits, answer alerts): remove exactly this section, then verify the earlier baselines.
 const tools=fs.readFileSync(new URL('./flix-creator-tools.rules',import.meta.url),'utf8');
 if(tools&&p.split(tools).length===2){checkRules(p.replace(tools,()=>''),l.replace(tools,()=>''));return 'apply';}
 // Creators leaving by themselves: remove exactly this section, then verify the earlier baselines.
 const leaving=fs.readFileSync(new URL('./flix-creator-leave.rules',import.meta.url),'utf8');
 if(leaving&&p.split(leaving).length===2){checkRules(p.replace(leaving,()=>''),l.replace(leaving,()=>''));return 'apply';}
 // Viewer plaza: remove exactly this section, then verify the earlier baselines.
 const plaza=fs.readFileSync(new URL('./flix-plaza.rules',import.meta.url),'utf8');
 if(plaza&&p.split(plaza).length===2){checkRules(p.replace(plaza,()=>''),l.replace(plaza,()=>''));return 'apply';}
 // Creator questions: remove exactly this section, in its current or its first released form, then verify the earlier baselines.
 const questions=fs.readFileSync(new URL('./flix-questions.rules',import.meta.url),'utf8');
 if(questions&&p.split(questions).length===2){checkRules(p.replace(questions,()=>''),l.replace(questions,()=>'').replace(beforePairedAuthorDelete(questions),()=>''));return 'apply';}
 // Channel-only consent handover: undo exactly this change, then verify the earlier baselines.
 if(p.split(channelConsentOwner).length===2){checkRules(beforeConsentHandover(p),l);return 'apply';}
 const registrationBlock="  // BEGIN DAILY NEW WORK BUDGET\n  match /flixAutomation/newWorkBudget {\n   allow get: if flixAdmin();\n   allow list,delete: if false;\n   function validBudget() {\n    return flixAdmin() && request.resource.data.keys().hasOnly(['day','used','updatedAt'])\n      && request.resource.data.day == flixDay() && request.resource.data.used is int\n      && request.resource.data.used >= 1 && request.resource.data.used <= 3\n      && request.resource.data.updatedAt == request.time;\n   }\n   allow create: if validBudget();\n   allow update: if validBudget() && (resource.data.day < request.resource.data.day ||\n      (resource.data.day == request.resource.data.day && request.resource.data.used > resource.data.used));\n  }\n  // END DAILY NEW WORK BUDGET\n";
 if(p.includes(registrationBlock)){const prior=p.replace(registrationBlock,'');if(prior===l)return 'apply';checkRules(prior,l);return 'apply';}
 const genres=fs.readFileSync(new URL('./flix-genre-settings.rules',import.meta.url),'utf8');
 if(genres&&p.includes(genres)){
  const prior=p.replace(genres,'');
  if(createHash('sha256').update(prior).digest('hex')!=='32ed7fe9b6340dc2ea76704ea69612907fc21d82fbf43c477663e6546d47e6d5')throw Error('Genre settings rules differ from known baseline');
  checkRules(prior,l);return 'apply';
 }
 const metrics=fs.readFileSync(new URL('./flix-youtube-refresh.rules',import.meta.url),'utf8');
 if(metrics&&p.includes(metrics)){
  const prior=p.replace(metrics,'');
  if(createHash('sha256').update(prior).digest('hex')!=='be8c81fd3ead8a2efd4ce6a1c2d56073f718d38ab433ace59a6a34e850ab9445'||
     createHash('sha256').update(p).digest('hex')!=='32ed7fe9b6340dc2ea76704ea69612907fc21d82fbf43c477663e6546d47e6d5')throw Error('YouTube refresh rules differ from known migration');
  checkRules(prior,l);return 'apply';
 }
 const services=fs.readFileSync(new URL('./flix-studio-services.rules',import.meta.url),'utf8');
 if(p.includes(services)){
  const before=p.replace(services,'').replace('&& validStudioExtras(d) && studioText(d.bio,1500)','&& studioText(d.bio,1500)')
    .replace("'channel','video','extra','updatedAt'", "'channel','video','updatedAt'")
    .replace("'channel','video','extra','catalogName'", "'channel','video','catalogName'");
  if(createHash('sha256').update(before).digest('hex')!=='c058461c166a97bd92ed0cdb45989113f3e4b9fb30167e83be237693f5f7ecf7'||
     createHash('sha256').update(p).digest('hex')!=='be8c81fd3ead8a2efd4ce6a1c2d56073f718d38ab433ace59a6a34e850ab9445')throw Error('Studio rules differ from known migration');
  checkRules(before,l);return 'apply';
 }
const ops=fs.readFileSync(new URL('./flix-operations.rules',import.meta.url),'utf8');
const previousOps=p.replace(ops,'');
if(previousOps!==p&&createHash('sha256').update(previousOps).digest('hex')==='e0a223af9b50826370d9ec529dc81e739c90b6805f401b7cef6a1e4476c7ca2b'){
 if(l===previousOps)return 'apply';
 checkRules(previousOps,l);return 'apply';
}
const rightsChannelBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-channel-rights-20261204.rules',import.meta.url),'utf8'));if(p===normalize(channelRightsRulesUpgrade(rightsChannelBase))){if(l===rightsChannelBase)return 'apply';checkRules(rightsChannelBase,l);return 'apply';}const withdrawalBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-auto-withdrawal-20261204.rules',import.meta.url),'utf8'));if(p===normalize(autoWithdrawalRulesUpgrade(withdrawalBase))){if(l===withdrawalBase)return 'apply';checkRules(withdrawalBase,l);return 'apply';}const manualBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-manual-consent-20261203.rules',import.meta.url),'utf8'));if(p===normalize(manualConsentRulesUpgrade(manualBase))){if(l===manualBase)return 'apply';checkRules(manualBase,l);return 'apply';}const alertBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-admin-alerts-20261203.rules',import.meta.url),'utf8'));if(p===normalize(adminAlertRulesUpgrade(alertBase))){if(l===alertBase)return 'apply';checkRules(alertBase,l);return 'apply';}const videoBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-operator-videos-20261202.rules',import.meta.url),'utf8'));if(p===normalize(operatorVideosRulesUpgrade(videoBase))){if(l===videoBase)return 'apply';checkRules(videoBase,l);return 'apply';}const consentBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-channel-consent-20261202.rules',import.meta.url),'utf8'));if(p===normalize(channelConsentRulesUpgrade(consentBase))){if(l===consentBase)return 'apply';checkRules(consentBase,l);return 'apply';}const feedbackBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-feedback-template-20261202.rules',import.meta.url),'utf8'));if(p===normalize(feedbackTemplateRulesUpgrade(feedbackBase))){if(l===feedbackBase)return 'apply';checkRules(feedbackBase,l);return 'apply';}const roleBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-role-workspaces-20261201.rules',import.meta.url),'utf8'));if(p===normalize(requestDeleteRulesUpgrade(roleBase))){if(l===roleBase)return 'apply';checkRules(roleBase,l);return 'apply';}const launchBase=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-launch-audit-20261201.rules',import.meta.url),'utf8'));if(p===normalize(launchRulesUpgrade(launchBase))){if(l===launchBase)return 'apply';checkRules(launchBase,l);return 'apply';}const outreachBase=normalize(p.replace(/^  \/\/ BEGIN FLIX CREATOR OUTREACH\n[\s\S]*?^  \/\/ END FLIX CREATOR OUTREACH\n/m,''));if(outreachBase!==p){const known=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-creator-outreach-20261201.rules',import.meta.url),'utf8'));if(outreachBase!==known)throw Error('Creator outreach differs from known baseline');if(l===known)return 'apply';checkRules(known,l);return 'apply';}const approvalBase=normalize(p.replace(/^  \/\/ BEGIN FLIX CREATOR APPROVALS\n[\s\S]*?^  \/\/ END FLIX CREATOR APPROVALS\n/m,''));if(approvalBase!==p){const known=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-creator-approvals-20261201.rules',import.meta.url),'utf8'));if(approvalBase!==known)throw Error('Creator approvals differ from known baseline');if(l===known)return 'apply';checkRules(known,l);return 'apply';}const studioBase=normalize(p.replace(/^  \/\/ BEGIN FLIX CREATOR STUDIO\n[\s\S]*?^  \/\/ END FLIX CREATOR STUDIO\n/m,''));if(studioBase!==p){const known=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-creator-studio-20261201.rules',import.meta.url),'utf8'));if(studioBase!==known)throw Error('Creator studio rules differ from known baseline');if(l===known)return 'apply';checkRules(known,l);return 'apply';}const rightsBaseline=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-rights-20261130.rules',import.meta.url),'utf8'));const rightsUpgrade=normalize(rightsBaseline.replace("id == request.auth.uid + '_' + string(flixDay()));","(id == request.auth.uid + '_' + string(flixDay()) || id == request.auth.uid + '_' + string(flixDay()) + '_rights'));").replace("allow create: if flixViewer() && id == request.auth.uid + '_' + string(flixDay())\n    && request.resource.data.keys().hasOnly(['uid','day','kind','videoId','status','createdAt'])","allow create: if flixViewer() && id == request.auth.uid + '_' + string(flixDay()) + (request.resource.data.kind == 'report_rights' ? '_rights' : '')\n    && request.resource.data.keys().hasOnly(['uid','day','kind','videoId','status','createdAt'])").replace("'report_metadata','report_wrong']","'report_metadata','report_wrong','report_rights']"));if(l===rightsBaseline&&p===rightsUpgrade)return 'apply';const archived=normalize(fs.readFileSync(new URL('../docs/archive/firestore-before-retirement-20261129.rules',import.meta.url),'utf8'));if(l===archived&&(p===normalize(archived.replace(/  function moderator\(\) \{[\s\S]*?(?=  \/\/ BEGIN FLIX ADMIN RULES)/,'  // Retired life/community tools: no client access. Existing documents are preserved.\n'))||(p===rightsUpgrade&&rightsBaseline===normalize(archived.replace(/  function moderator\(\) \{[\s\S]*?(?=  \/\/ BEGIN FLIX ADMIN RULES)/,'  // Retired life/community tools: no client access. Existing documents are preserved.\n')))))return 'apply';const marker=/^  \/\/ BEGIN FLIX ADMIN RULES\n[\s\S]*?^  \/\/ END FLIX ADMIN RULES\n/m;const baseline=p.replace(marker,'');const previous=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-admin-rules.txt',import.meta.url),'utf8')));const automation=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-automation-rules.txt',import.meta.url),'utf8')));const legacy=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-legacy-admin-rules.txt',import.meta.url),'utf8')));const stats=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-stats-rules.txt',import.meta.url),'utf8')));const refresh=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-refresh-rules.txt',import.meta.url),'utf8')));const curation=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-curation-rules.txt',import.meta.url),'utf8')));const review=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-review-rules.txt',import.meta.url),'utf8')));const quick=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-quick-review-rules.txt',import.meta.url),'utf8')));const experience=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-experience-rules.txt',import.meta.url),'utf8')));const essentials=normalize(p.replace(marker,()=>fs.readFileSync(new URL('./flix-previous-essentials-rules.txt',import.meta.url),'utf8')));if(baseline===p||marker.test(baseline)||(normalize(baseline)!==l&&previous!==l&&automation!==l&&legacy!==l&&stats!==l&&refresh!==l&&curation!==l&&review!==l&&quick!==l&&experience!==l&&essentials!==l))throw Error('Active Firestore rules differ from the known baseline. No rules will be deployed. Compare the console rules and preserve all unrelated paths.');return 'apply'}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const live=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const files=live.source?.files;if(!Array.isArray(files)||files.length!==1||typeof files[0].content!=='string')throw Error('Unable to verify active rules source');console.log(checkRules(fs.readFileSync('firestore.rules','utf8'),files[0].content))}
