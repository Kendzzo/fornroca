import { describe, it, expect, vi } from 'vitest';
vi.mock('@/integrations/supabase/client',()=>({supabase:{}}));
import { summarizeWorkspace } from '@/portal/workspace-summary';
import type { DocumentRequest } from '@/portal/management';
function r(doc_type:string,status:string,year:number|null=null,assigned_at='2026-01-01'):DocumentRequest {
 return {id:doc_type+assigned_at,doc_type,status,exercise_year:year,assigned_at,choice:null} as DocumentRequest;
}
describe('worker workspace progress',()=>{
 it('does not imply compliance with no assignments',()=>expect(summarizeWorkspace([],true)).toEqual({expected:4,completed:0,action:0,review:0,unavailable:4,ready:false}));
 it('counts missing documents separately',()=>expect(summarizeWorkspace([r('cameras','signed')],true)).toMatchObject({expected:4,completed:1,unavailable:3,ready:false}));
 it('separates actions from employer review',()=>expect(summarizeWorkspace([r('cameras','pending_signature'),r('rotation','signed'),r('medical','pending_response'),r('carnet','pending_review')],true)).toEqual({expected:4,completed:1,action:2,review:1,unavailable:0,ready:false}));
 it('excludes certificate when not applicable',()=>expect(summarizeWorkspace([r('cameras','signed'),r('rotation','signed'),r('medical','responded'),r('carnet','pending_upload')],false)).toMatchObject({expected:3,completed:3,ready:true}));
 it('historical annual signature does not satisfy latest pending exercise',()=>expect(summarizeWorkspace([r('medical','responded',2025),r('medical','pending_response',2026)],false)).toMatchObject({completed:0,action:1,ready:false}));
 it('a rejected certificate needs action',()=>expect(summarizeWorkspace([r('carnet','rejected')],true)).toMatchObject({action:1,ready:false}));
 it('a superseded request is not counted as complete',()=>expect(summarizeWorkspace([r('cameras','signed',null,'2025-01-01'),r('cameras','superseded',null,'2026-01-01')],true)).toMatchObject({completed:0,unavailable:4,ready:false}));
});
