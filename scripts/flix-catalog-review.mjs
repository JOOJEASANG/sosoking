import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {appendApproved} from './flix-catalog-validation.mjs';
export {validId,validateCatalog,durationSeconds,appendApproved} from './flix-catalog-validation.mjs';
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const [approvalsPath,candidatesPath='flix-review/candidates.json']=process.argv.slice(2);if(!approvalsPath)throw Error('Usage: node scripts/flix-catalog-review.mjs approvals.json [candidates.json]');const [catalog,candidates,approvals]=await Promise.all(['public/flix/catalog.json',candidatesPath,approvalsPath].map(async p=>JSON.parse(await fs.readFile(p,'utf8'))));const approved=appendApproved(catalog,candidates,approvals);await fs.writeFile('flix-review/approved-catalog.json',JSON.stringify(approved,null,2)+'\n');console.log('Review output written; public catalog unchanged. Inspect the diff before committing.')}
