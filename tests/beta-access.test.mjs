import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isPublicPath, version, policies, rememberPosition} from '../lib/beta.ts';

test('policies and recovery stay available before consent',()=>{
  for(const path of [...policies.map(name=>'/'+name),'/beta','/sign-in','/forgot-password','/reset-password','/auth/callback'])assert.ok(isPublicPath(path),path);
  for(const path of ['/communities','/messages','/settings','/api/calls','/privacy/private','/api/health/other'])assert.equal(isPublicPath(path),false,path);
});
test('database requires the current notice revision',()=>{
  const sql=readFileSync(new URL('../supabase/beta/invite-only.sql',import.meta.url),'utf8');
  assert.ok(sql.includes("select '"+version+"'::text"));
});
test('no saved position without available preference storage',()=>assert.equal(rememberPosition(),false));
