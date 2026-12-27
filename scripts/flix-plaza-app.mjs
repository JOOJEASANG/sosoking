import {readPublicCatalog} from './flix-public-cloud.mjs';
import {documentReader} from './flix-public-documents.mjs';
import {mountPlaza} from './flix-plaza.mjs';
const readDocument=documentReader({project:PUBLIC_PROJECT,client:()=>import('/cloud-live.js')});
const works=async()=>{const live=await readPublicCatalog().catch(()=>null);if(live)return live;const saved=await fetch('/catalog.json');if(!saved.ok)throw Error('작품 목록을 불러오지 못했습니다.');return saved.json()};
void mountPlaza(document.getElementById('plaza'),{works,
 counts:async month=>(await readDocument('plaza-'+month))?.counts||{},
 vote:async id=>(await import('/plaza/vote.js')).vote(id)});
