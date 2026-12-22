import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
// The custom domain sosoking.co.kr is connected to this original site.
export const DOMAIN_SITE='sosoking-481e6';
// Firebase allows one site per target. Derive the second entry so headers and redirects never drift.
export function deployConfig(config){
 const {target,...shared}=config.hosting;
 if(!target||target===DOMAIN_SITE)throw Error('Unexpected hosting target');
 return {...config,hosting:[{site:DOMAIN_SITE,...shared},{target,...shared}]};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv[2])throw Error('Output path required');
 fs.writeFileSync(process.argv[2],JSON.stringify(deployConfig(JSON.parse(fs.readFileSync('firebase.json','utf8'))),null,2));
}
