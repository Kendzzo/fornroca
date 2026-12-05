// @vitest-environment node
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import postgres from 'postgres';
import { randomUUID } from 'node:crypto';

// Never accept a connection URL or production credentials in this test suite.
const socket = process.env.FORNROCA_LOCAL_TEST_SOCKET;
if (socket && !socket.startsWith('/tmp/fornroca-')) throw new Error('LOCAL_SOCKET_REQUIRED');
const sql = postgres({ host: socket || '/tmp/fornroca-unused', port: 55432, user: 'local_test', password: '', database: 'postgres', ssl: false, max: 2 });
let a: string, b: string, userA: string, userB: string, admin: string;
async function request(type: string) {
  const [r] = await sql`select * from document_requests where worker_id=${a} and doc_type=${type} order by exercise_year desc nulls last limit 1`;
  return r;
}
async function operation(type = 'medical', choice = 'decline', previous: string | null = null) {
  const r = await request(type);
  const [o] = await sql`insert into document_operations(request_id,worker_id,template_id,choice,worker_snapshot,corporate_snapshot,presented_hash,preview_path,previous_signature_id)
    values(${r.id},${a},${r.template_id},${type === 'medical' ? choice : null},${sql.json({ full_name: 'Prueba local', dni: 'LOCAL' })},${sql.json({ company_name: 'Local' })},'preview-hash','local/preview.pdf',${previous}) returning *`;
  return o;
}
async function finalize(id: string) {
  const [r] = await sql`select finalize_document_signature(${sql.json({ operation_id: id, doc_version: '1', signature_path: 'local/ink.png', signed_pdf_path: 'local/signed.pdf', signed_pdf_hash: 'pdf-hash', template_hash: 'template-hash', declaration_text: 'Prueba local' })}) as id`;
  return r.id as string;
}
async function asUser(id: string, query: string) {
  return sql.begin(async tx => {
    await tx`set local role authenticated`;
    await tx`select set_config('request.jwt.claim.sub',${id},true)`;
    return tx.unsafe(query);
  });
}
async function upload(path: string) {
  const r = await request('carnet');
  const [f] = await sql`select register_worker_certificate(${r.id},${a},${path},'local.pdf',100,'application/pdf','local-hash') as id`;
  return f.id as string;
}

describe.skipIf(!socket)('Document operations against isolated PostgreSQL', () => {
  beforeAll(async () => { await sql`select 1`; });
  afterAll(async () => { await sql.end(); });
  beforeEach(async () => {
    userA = randomUUID(); userB = randomUUID(); admin = randomUUID();
    await sql`insert into auth.users(id) values(${userA}),(${userB}),(${admin})`;
    await sql`insert into user_roles(user_id,role) values(${admin},'admin')`;
    const rows = await sql`insert into workers(user_id,dni,birth_code,full_name) values(${userA},${userA},'010190','Local A'),(${userB},${userB},'010190','Local B') returning id`;
    a = rows[0].id; b = rows[1].id;
  });
  it('assigns exactly four categories on creation without duplicate syncs', async () => {
    await sql`select ensure_worker_documents(${a})`; await sql`select ensure_worker_documents(${a})`;
    const rows = await sql`select doc_type from document_requests where worker_id=${a} order by doc_type`;
    expect(rows.map(r => r.doc_type)).toEqual(['cameras','carnet','medical','rotation']);
  });
  it('hides the other worker requests and files using RLS', async () => {
    await upload(`${a}/vault/local.pdf`);
    expect((await asUser(userB, `select * from document_requests where worker_id='${a}'`)).length).toBe(0);
    expect((await asUser(userB, `select * from worker_files where worker_id='${a}'`)).length).toBe(0);
    expect((await asUser(userA, `select * from document_requests where worker_id='${a}'`)).length).toBe(4);
  });
  it('forbids client-created signatures and privileged signing RPC calls', async () => {
    await expect(asUser(userA, `insert into signatures(worker_id,doc_key,doc_version,signer_name,signature_path,content_hash) values('${a}','medical','1','Forged','x','x')`)).rejects.toThrow(/permission denied/);
    const o = await operation();
    await expect(asUser(userA, `select claim_document_operation('${o.id}','${a}','x')`)).rejects.toThrow(/permission denied/);
  });
  it('only lets medically authorized admins read another worker decision', async () => {
    expect((await asUser(admin, `select * from document_requests where worker_id='${a}' and doc_type='medical'`)).length).toBe(0);
    await sql`insert into medical_authorizations(user_id) values(${admin})`;
    expect((await asUser(admin, `select * from document_requests where worker_id='${a}' and doc_type='medical'`)).length).toBe(1);
  });
  it('completes a signed NO and keeps two declarations when the choice changes', async () => {
    const first = await operation(); await sql`select claim_document_operation(${first.id},${a},'ink')`;
    const firstId = await finalize(first.id);
    expect((await request('medical')).status).toBe('responded');
    expect((await request('medical')).choice).toBe('decline');
    const second = await operation('medical','accept',firstId);
    await sql`select claim_document_operation(${second.id},${a},'ink2')`; await finalize(second.id);
    expect((await request('medical')).choice).toBe('accept');
    expect((await sql`select id from signatures where worker_id=${a}`).length).toBe(2);
  });
  it('is idempotent under concurrent finalization and creates exactly one audit record', async () => {
    const o = await operation('cameras'); await sql`select claim_document_operation(${o.id},${a},'ink')`;
    const ids = await Promise.all([finalize(o.id),finalize(o.id)]);
    expect(ids[0]).toBe(ids[1]);
    expect((await sql`select id from signatures where operation_id=${o.id}`).length).toBe(1);
    expect((await sql`select id from signature_audit where operation_id=${o.id}`).length).toBe(1);
    expect((await request('cameras')).status).toBe('signed');
  });
  it('rejects a competing preview and a changed signature after confirmation', async () => {
    const one = await operation(), two = await operation();
    await sql`select claim_document_operation(${one.id},${a},'ink')`;
    await expect(sql`select claim_document_operation(${two.id},${a},'ink')`).rejects.toThrow('SIGNING_IN_PROGRESS');
    await expect(sql`select claim_document_operation(${one.id},${a},'changed')`).rejects.toThrow('SIGNATURE_CHANGED');
    await finalize(one.id);
    await expect(sql`select claim_document_operation(${two.id},${a},'ink')`).rejects.toThrow('DOCUMENT_ALREADY_CHANGED');
  });
  it('rejects expired previews before confirmation', async () => {
    const o = await operation(); await sql`update document_operations set expires_at=now()-interval '1 minute' where id=${o.id}`;
    await expect(sql`select claim_document_operation(${o.id},${a},'ink')`).rejects.toThrow('PREVIEW_EXPIRED');
  });
  it('never changes immutable signed evidence even for service writes', async () => {
    const o = await operation(); await sql`select claim_document_operation(${o.id},${a},'ink')`; const id = await finalize(o.id);
    await expect(sql`update signatures set choice='accept' where id=${id}`).rejects.toThrow('SIGNED_RECORD_IMMUTABLE');
    await expect(sql`delete from signature_audit where operation_id=${o.id}`).rejects.toThrow('SIGNED_RECORD_IMMUTABLE');
  });
  it('registers a certificate once and requires a rejection reason', async () => {
    const id = await upload(`${a}/vault/certificates/a.pdf`);
    expect(await upload(`${a}/vault/certificates/a.pdf`)).toBe(id);
    expect((await request('carnet')).status).toBe('pending_review');
    await expect(sql`select review_worker_certificate(${id},'rejected','',${admin})`).rejects.toThrow('REJECTION_REASON_REQUIRED');
    await sql`select review_worker_certificate(${id},'rejected','Copia incompleta',${admin})`;
    expect((await request('carnet')).status).toBe('rejected');
  });
  it('preserves rejection history when a replacement is approved', async () => {
    const old = await upload(`${a}/vault/certificates/old.pdf`);
    await sql`select review_worker_certificate(${old},'rejected','Copia incompleta',${admin})`;
    const next = await upload(`${a}/vault/certificates/new.pdf`);
    await sql`select review_worker_certificate(${next},'validated','',${admin})`;
    const [previous] = await sql`select * from worker_files where id=${old}`;
    expect(previous.validation_status).toBe('superseded'); expect(previous.rejection_reason).toBe('Copia incompleta'); expect(previous.replaced_by).toBe(next);
    expect((await request('carnet')).status).toBe('validated');
  });
  it('never lets an older pending certificate override a newer one', async () => {
    const old = await upload(`${a}/vault/certificates/old.pdf`); await upload(`${a}/vault/certificates/new.pdf`);
    await expect(sql`select review_worker_certificate(${old},'validated','',${admin})`).rejects.toThrow('CERTIFICATE_NOT_PENDING');
    expect((await request('carnet')).status).toBe('pending_review');
  });
  it('blocks vault downloads through ordinary storage RLS', async () => {
    await sql`insert into storage.objects(bucket_id,name) values('worker-files',${`${a}/vault/signed/local.pdf`})`;
    expect((await asUser(userA, `select * from storage.objects where name='${a}/vault/signed/local.pdf'`)).length).toBe(0);
    expect((await asUser(admin, `select * from storage.objects where name='${a}/vault/signed/local.pdf'`)).length).toBe(0);
  });
  it('creates no requests for inactive workers and assigns on reactivation', async () => {
    const [w] = await sql`insert into workers(dni,birth_code,full_name,active) values(${randomUUID()},'010190','Inactive local',false) returning id`;
    expect((await sql`select id from document_requests where worker_id=${w.id}`).length).toBe(0);
    await sql`update workers set active=true where id=${w.id}`;
    expect((await sql`select id from document_requests where worker_id=${w.id}`).length).toBe(4);
  });
});