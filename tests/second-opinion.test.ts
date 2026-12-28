import test from 'node:test'
import assert from 'node:assert/strict'
import { askModel, MODELS, namesKnown, NoAllowance, promptFor, readOpinion, secondOpinion, usable, type Opinion } from '../api/_lib/secondOpinion'
import { newPass } from '../api/_lib/guestPass'
import { OPEN_ACCESS } from '../api/_lib/openAccess'
import handler from '../api/second-opinion'
import { compareOpinions } from '../src/lib/identifyScore'

const list = namesKnown()
const good = (over = {}) => JSON.stringify({ parasite: true, candidates: ['鞭蟲', '鉤蟲', '蟯蟲'], seen: '兩端有塞', ...over })
const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
async function call(req: any) {
  const out: any = { status: 200 }
  const res: any = { setHeader: () => {}, status: (s: number) => { out.status = s; return res }, json: (b: any) => { out.body = b; return res } }
  await handler({ method: 'POST', ...req, headers: { 'user-agent': 'Mozilla/5.0 Chrome/141', 'x-real-ip': '203.0.113.20', host: 'site.test', ...req.headers } }, res)
  return out
}
const cookie = () => newPass().split(';')[0]

test('every name the site knows can be read back from a reply', () => {
  assert.equal(list.length, 84)
  assert.equal(new Set(list.map(c => c.zh)).size, 84)
  for (const c of list) {
    const others = list.filter(o => o !== c).slice(0, 2)
    const r = readOpinion(good({ candidates: [`${c.zh}｜${c.latin}`, others[0].zh, others[1].zh] }), list)
    assert.equal(r.candidates[0].key, c.key, c.zh)
  }
  assert.ok(promptFor(list).includes('肝吸蟲'))
})

test('a reply without three different names from the list is refused', () => {
  assert.throws(() => readOpinion('我覺得是鞭蟲', list))
  assert.throws(() => readOpinion(good({ candidates: ['鞭蟲', '鞭蟲', '鉤蟲'] }), list))
  assert.throws(() => readOpinion(good({ candidates: ['鞭蟲', '外星蟲', '鉤蟲'] }), list))
  assert.equal(readOpinion('```json\n' + good({ parasite: false }) + '\n```', list).parasite, false)
})

test('the next model is asked when one is out of allowance or fails', async () => {
  const answer: Opinion = readOpinion(good(), list), asked: string[] = []
  const models = MODELS.map(m => ({ ...m, id: `t1-${m.id}` }))
  const r = await secondOpinion('x', async m => {
    asked.push(m.id)
    if (asked.length === 1) throw new Error('429 RESOURCE_EXHAUSTED per_day')
    if (asked.length === 2) throw new Error('reply is not JSON')
    return answer
  }, models)
  assert.equal(r.by, models[2])
  asked.length = 0
  await secondOpinion('x', async m => { asked.push(m.id); return answer }, models)
  assert.deepEqual(asked, [models[1].id]) // the used-up one is left alone
  const spent = MODELS.map(m => ({ ...m, id: `t2-${m.id}` }))
  await assert.rejects(secondOpinion('x', async () => { throw new Error('HTTP 429') }, spent), NoAllowance)
  await assert.rejects(secondOpinion('x', async () => answer, spent), NoAllowance)
})

test('the endpoint needs a pass, a JPEG and a key of its own', async () => {
  delete process.env.IDENTIFY_GEMINI_API_KEY; delete process.env.IDENTIFY_GROQ_API_KEY
  assert.equal((await call({ body: { image: photo } })).status, 401)
  if (!OPEN_ACCESS) return
  process.env.GEMINI_API_KEY ||= 'the-tutor-key'
  assert.deepEqual(usable(), []) // never borrows the tutor's key
  const pass = { cookie: cookie() }
  assert.deepEqual((await call({ method: 'GET', headers: pass })).body, { companies: [] })
  assert.equal((await call({ headers: pass, body: { image: photo } })).status, 503)
  for (const image of ['', 'data:image/png;base64,iVBORw0KGgo=', 'https://example.org/a.jpg']) assert.equal((await call({ headers: pass, body: { image } })).status, 400)
})

test('one visitor cannot use up the allowance', async () => {
  if (!OPEN_ACCESS) return
  const real = globalThis.fetch
  process.env.IDENTIFY_GROQ_API_KEY = 'x'
  globalThis.fetch = (async () => new Response(JSON.stringify({ choices: [{ message: { content: good() } }] }))) as any
  try {
    const headers = { cookie: cookie() }, got = []
    for (let i = 0; i < 4; i++) got.push(await call({ headers, body: { image: photo } }))
    assert.deepEqual(got.map(g => g.status), [200, 200, 200, 429])
    assert.equal(got[0].body.company, 'Groq')
    assert.equal(got[0].body.candidates[0].zh, '鞭蟲')
    assert.equal((await askModel(MODELS.find(m => m.company === 'Groq')!, 'x', AbortSignal.timeout(1000))).parasite, true)
  } finally { globalThis.fetch = real; delete process.env.IDENTIFY_GROQ_API_KEY }
})

test('two answers are compared by what they share', () => {
  assert.deepEqual(compareOpinions(['a', 'b', 'c'], ['a', 'd', 'e']), { kind: 'same', shared: 'a' })
  assert.deepEqual(compareOpinions(['a', 'b', 'c'], ['b', 'a', 'e']), { kind: 'overlap', shared: 'a' })
  assert.deepEqual(compareOpinions(['a', 'b', 'c'], ['d', 'e', 'f']), { kind: 'differ', shared: null })
  assert.deepEqual(compareOpinions([], ['d']), { kind: 'only-theirs', shared: null })
  assert.deepEqual(compareOpinions(['a'], []), { kind: 'none', shared: null })
})
