import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { firstAnswer, MODELS, namesKnown, NoAllowance, promptFor, readComparison, readOpinion, usable, weigh, type Opinion } from '../api/_lib/secondOpinion'
import { newPass } from '../api/_lib/guestPass'
import { OPEN_ACCESS } from '../api/_lib/openAccess'
import handler from '../api/second-opinion'
import { settle, toCompare } from '../src/lib/identifyScore'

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
  const models = ['a', 'b', 'c'].map(id => ({ ...MODELS[0], id: `t1-${id}` }))
  const r = await firstAnswer(async m => {
    asked.push(m.id)
    if (asked.length === 1) throw new Error('429 RESOURCE_EXHAUSTED per_day')
    if (asked.length === 2) throw new Error('reply is not JSON')
    return answer
  }, models)
  assert.equal(r.by, models[2])
  asked.length = 0
  await firstAnswer(async m => { asked.push(m.id); return answer }, models)
  assert.deepEqual(asked, [models[1].id]) // the used-up one is left alone
  const spent = ['a', 'b'].map(id => ({ ...MODELS[0], id: `t2-${id}` }))
  await assert.rejects(firstAnswer(async () => { throw new Error('HTTP 429') }, spent), NoAllowance)
  await assert.rejects(firstAnswer(async () => answer, spent), NoAllowance)
})

test('the endpoint needs a pass, a JPEG and a key of its own', async () => {
  delete process.env.IDENTIFY_GEMINI_API_KEY
  assert.equal((await call({ body: { image: photo } })).status, 401)
  if (!OPEN_ACCESS) return
  process.env.GEMINI_API_KEY ||= 'the-tutor-key'
  assert.deepEqual(usable(), []) // never borrows the tutor's key
  const pass = { cookie: cookie() }
  assert.deepEqual((await call({ method: 'GET', headers: pass })).body, { companies: [] })
  assert.equal((await call({ headers: pass, body: { image: photo } })).status, 503)
  for (const image of ['', 'data:image/png;base64,iVBORw0KGgo=', 'https://example.org/a.jpg']) assert.equal((await call({ headers: pass, body: { image } })).status, 400)
})

test('a photo can be weighed against known photos of the right species only', () => {
  const known: string[][] = JSON.parse(fs.readFileSync('public/models/identify/known/known.json', 'utf8'))
  assert.ok(known.length > 400)
  for (const [key, id, credit, page] of known) {
    assert.ok(list.some(c => c.key === key), key); assert.ok(fs.existsSync(`public/models/identify/known/${id}.jpg`), id)
    assert.ok(credit.includes(' · ') && page.startsWith('http'), id); assert.doesNotMatch(credit, /疾病管制署|疾管署/)
  }
  const meta = JSON.parse(fs.readFileSync('public/models/identify/meta.json', 'utf8')), refs = JSON.parse(fs.readFileSync('public/models/identify/refs.json', 'utf8'))
  assert.ok(meta.version) // the vectors must have the length of those shipped with the model
  assert.equal(fs.statSync('public/models/identify/known/known.bin').size / known.length, fs.statSync('public/models/identify/refs.bin').size / refs.cls.length)
  const [a, b] = [known[0], known.find(k => k[0] !== known[0][0])!]
  const w = weigh([{ key: a[0], photos: [a[1], b[1], '../meta'] }, { key: b[0], photos: [] }, { key: a[0], photos: [] }, { key: '沒有這種', photos: [] }], () => 0.99)
  assert.deepEqual(w.map(c => [c.key, c.photos.length]), [[a[0], 1], [b[0], 0]])
  assert.ok(w[0].features.includes('：'))
})

test('a comparison is read by its letters', () => {
  const three = list.slice(0, 3)
  const r = readComparison(JSON.stringify({ checks: [], ranking: ['候選 B', 'A', 'Z'], sure: 140, seen: '有蓋' }), three)
  assert.deepEqual(r, { ranking: [three[1].key, three[0].key, three[2].key], sure: 100, seen: '有蓋' })
  assert.throws(() => readComparison('{"ranking":[]}', three))
})

test('one visitor cannot use up the allowance', async () => {
  if (!OPEN_ACCESS) return
  const real = globalThis.fetch
  process.env.IDENTIFY_GEMINI_API_KEY = 'x'
  let reply = good()
  globalThis.fetch = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] } }] }), { headers: { 'Content-Type': 'application/json' } })) as any
  try {
    const headers = { cookie: cookie() }, got = []
    for (let i = 0; i < 4; i++) got.push(await call({ headers, body: { image: photo } }))
    assert.deepEqual(got.map(g => g.status), [200, 200, 200, 429])
    assert.equal(got[0].body.company, 'Google')
    assert.equal(got[0].body.candidates[0].zh, '鞭蟲')
    reply = JSON.stringify({ checks: [], ranking: ['B', 'A'], sure: 80, seen: '兩端有塞' })
    const both = await call({ headers, body: { image: photo, compare: list.slice(0, 2).map(c => ({ key: c.key, photos: [] })) } })
    assert.equal(both.status, 200) // counted apart from the first look
    assert.deepEqual([...both.body.ranking].sort(), list.slice(0, 2).map(c => c.key).sort())
    assert.equal((await call({ headers, body: { image: photo, compare: [{ key: 'x' }] } })).status, 400)
  } finally { globalThis.fetch = real; delete process.env.IDENTIFY_GEMINI_API_KEY }
})

test('two answers become one', () => {
  const o = (first: string[], ranking?: string[], sure = 90, parasite = true) => ({ parasite, first, compared: ranking ? { ranking, sure } : null })
  assert.deepEqual(toCompare(['a', 'b', 'c'], o(['a', 'd', 'e'])), []) // agreed, nothing to weigh
  assert.deepEqual(toCompare(['a', 'b', 'c'], o(['d', 'a', 'e'])), ['a', 'd', 'b', 'c', 'e'])
  assert.deepEqual(toCompare(['a'], o(['a', 'b', 'c'], undefined, 0, false)), ['a', 'b', 'c'])
  assert.deepEqual(settle(['a', 'b'], o(['a', 'd'])), { key: 'a', level: 'both', from: 'both' })
  assert.deepEqual(settle(['a', 'b'], o(['d', 'b'], ['d', 'a', 'b'])), { key: 'd', level: 'checked', from: 'outside' })
  assert.deepEqual(settle(['a', 'b'], o(['d', 'b'], ['a', 'd', 'b'])), { key: 'a', level: 'checked', from: 'site' })
  assert.equal(settle(['a', 'b'], o(['d', 'b'], ['d', 'a', 'b'], 60))!.level, 'open')
  assert.deepEqual(settle(['a', 'b'], o(['d', 'b'], ['d', 'a', 'b']), k => k !== 'd'), { key: 'a', level: 'open', from: 'site' }) // contradicts the specimen
  assert.deepEqual(settle(['a'], o(['b', 'c'], undefined, 0, false)), { key: 'a', level: 'open', from: 'site' })
  assert.equal(settle([], o([])), null)
})
