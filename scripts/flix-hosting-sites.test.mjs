import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {deployConfig,DOMAIN_SITE} from './flix-hosting-sites.mjs';
test('one build is released to the custom domain site and the named site with identical settings',()=>{
 const config=JSON.parse(fs.readFileSync('firebase.json','utf8')),{hosting,...rest}=deployConfig(config);
 assert.deepEqual(rest,{firestore:config.firestore});
 assert.deepEqual(hosting.map(h=>h.site||h.target),[DOMAIN_SITE,config.hosting.target]);
 const [{site,...first},{target,...second}]=hosting;
 assert.deepEqual(first,second);
 assert.equal(first.public,'dist-public');
 assert.throws(()=>deployConfig({hosting:{target:DOMAIN_SITE}}),/Unexpected/);
});
test('deployment verifies the public domain against the built files',()=>{
 const workflow=fs.readFileSync('.github/workflows/deploy.yml','utf8');
 assert.match(workflow,/for base in https:\/\/sosoking\.co\.kr /);
 assert.match(workflow,/cmp -s "\$live" "\$2"/);
});
