// The full database client: live genre changes, and the fallback for the direct reads.
import {getFirestore,doc,getDocFromServer,onSnapshot} from 'firebase/firestore';
import {firebaseApp} from './flix-firebase-client.mjs';
const reference=async name=>doc(getFirestore(await firebaseApp()),'flixPublic',name);

export async function readDocument(name){
 const snap=await getDocFromServer(await reference(name));
 return snap.exists()?snap.data():null;
}

export async function watchDocument(name,onChange){
 return onSnapshot(await reference(name),snap=>{
  if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)onChange(snap.exists()?snap.data():null);
 },()=>{});
}
