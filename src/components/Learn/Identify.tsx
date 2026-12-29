import React, { useEffect, useMemo, useRef, useState } from 'react';
import { range } from '../../learn/range';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Camera, Check, ChevronDown, Lasso, ImagePlus, Info, Loader2, Plus, RotateCcw, ScanSearch, ShieldCheck, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { getCompare, getSpecies, useAsync } from '../../learn/api';
import { portraitOfClass, portraitSrc } from '../../lib/portraits';
import { useLearn } from '../../learn/context';
import type { EggSize } from '../../learn/types';
import { cut, findField, findTargets, MARGIN, loadIdentifier, readPhoto, sharpSide, shippedPhoto, similarPhotos, wholeView, withoutSurround, type Reading, type Similar } from '../../learn/identify';
import { askFeatures, average, lengthInField, measured, percent, rank, readFeatures, settle, standsOut, tellApart, withView, type Candidate, type Field, type IdentifyMeta, type Specimen, type Square } from '../../lib/identifyScore';
import { PhotoFramer } from './PhotoFramer';
import { CameraDialog } from './CameraDialog';
import { AskOutside, HowSettled, type Told } from './SecondOpinion';
import { SecureImage } from './SecureImage';
import { Sci } from './RichText';

const SPECIMENS: { id: Specimen | null; label: string }[] = [
  { id: null, label: '不確定' }, { id: 'stool', label: '糞便／肛周' }, { id: 'blood', label: '血液' },
  { id: 'tissue', label: '組織／體液' }, { id: 'genital', label: '泌尿生殖道' }, { id: 'worm', label: '整隻蟲體／浸液標本' }, { id: 'arthropod', label: '節肢動物' },
];
const OBJECTIVES = [4, 10, 40, 100];
/** Below this many pixels, nuclei and shells no longer show and the names get guessed from the outline. */
const FEW_PIXELS = 90;
const MAX_VIEWS = 5;
const MAX_SIDE = 2400;

async function toCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high'; g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

/** `pixels`: length of the target in the photo as taken. `perField`: length of the target as a share of the eyepiece field; null when the field's edge is not in the photo. */
/** `sharp`: the same square as a JPEG in the photo's own resolution, kept for a second opinion; made here, sent only when asked for. */
interface View extends Reading { thumb: string; perField: number | null; pixels: number; sharp: string }

export default function Identify() {
  const { byId } = useLearn();
  const [meta, setMeta] = useState<IdentifyMeta | null>(null);
  const [progress, setProgress] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [views, setViews] = useState<View[]>([]);
  const [similar, setSimilar] = useState<{ all: Similar[]; best: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [drag, setDrag] = useState(false);
  // Specimen and objective are kept between photos: people stay at one slide and one magnification.
  const [specimen, setSpecimen] = useState<Specimen | null>(null);
  const [length, setLength] = useState('');
  const [objective, setObjective] = useState<number | null>(null);
  const [features, setFeatures] = useState<string[]>([]);
  const [targets, setTargets] = useState<Square[] | null>(null); // null while still looking
  const [hint, setHint] = useState(''); // what the first look at the whole photo came to
  const [source, setSource] = useState<HTMLCanvasElement | null>(null); // last photo, to circle another spot in it
  const manual = useRef(false); // the person asked to circle; do not answer on our own
  const touched = useRef(false);
  const stopLooking = useRef(() => {});
  const crop = useRef<(() => { canvas: HTMLCanvasElement; side: number; sharp: HTMLCanvasElement }) | null>(null);
  const picker = useRef<HTMLInputElement | null>(null);
  const results = useRef<HTMLDivElement | null>(null);
  const { data: compare } = useAsync(getCompare, []);

  const start = () => { setLoadError(''); loadIdentifier(setProgress).then(l => setMeta(l.meta)).catch(e => setLoadError(/\p{Script=Han}/u.test(e?.message || '') ? e.message : '辨識模型讀取失敗，請確認網路後再試。')); };
  useEffect(start, []);

  const field = useMemo(() => photo && findField(photo), [photo]);
  const readView = async (canvas: HTMLCanvasElement, side: number, sharp: HTMLCanvasElement): Promise<View> => {
    const clean = withoutSurround(canvas);
    return { ...(await readPhoto(clean)), sharp: sharp.toDataURL('image/jpeg', 0.92), thumb: clean.toDataURL('image/jpeg', 0.8), pixels: side / MARGIN, perField: field && side / MARGIN / (field.radius * 2) };
  };
  /** A target the program framed itself, read together with the view around it. */
  const readFound = async (t: Square): Promise<View> => {
    const view = await readView(cut(photo!, t), t.size, cut(photo!, t, sharpSide(t.size))), around = wholeView(photo!, field);
    if (t.size > around.size * 0.9) return view;
    return { ...view, probs: withView(view.probs, (await readPhoto(withoutSurround(cut(photo!, around)))).probs, meta!.sure) };
  };
  const estimate = (list: View[], x: number | null) => {
    const known = list.flatMap(v => v.perField === null ? [] : [v.perField]);
    return x && known.length ? lengthInField(average(known.map(v => [v]))[0], { radius: 0.5 }, x) : null;
  };

  const take = async (file: Blob | null | undefined) => {
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) { toast.error('請選擇圖片檔。'); return; }
    try { setPhoto(await toCanvas(file)); } catch { toast.error('這張圖片打不開，請改用 JPG 或 PNG。'); }
  };
  const takeRef = useRef(take); takeRef.current = take;
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); takeRef.current(f); } };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, []);

  // Look for the specimen in every new photo, but never pull the frame away from someone who is already moving it.
  useEffect(() => {
    let stop = false;
    stopLooking.current = () => { stop = true; };
    touched.current = false; setTargets(null); setHint('');
    if (!photo || !meta) return;
    const asked = manual.current;
    manual.current = false;
    if (asked) { setTargets([]); return; }
    (async () => {
      const t = await findTargets(photo, field, () => stop);
      if (stop) return;
      if (t[0] && (standsOut(t) || t[0].score >= meta.sure)) {
        // Obvious where to look: answer right away, unless the name is unsure and other targets compete, or the person has started framing.
        const view = await readFound(t[0]);
        const near = await similarPhotos([view]);
        if (stop) return;
        const { verdict } = rank(view.probs, meta, { specimen, cosine: near.best, length: estimate([view], objective), stage: view.stage });
        if (!touched.current && (standsOut(t) || verdict === 'match')) { await show(view); return; }
      }
      if (!t.length) {
        const side = Math.min(photo.width, photo.height);
        const whole = rank((await readPhoto(withoutSurround(cut(photo, { x: (photo.width - side) / 2, y: (photo.height - side) / 2, size: side })))).probs, meta);
        if (stop) return;
        setHint(whole.verdict === 'none' && whole.candidates[0].cls.kind === 'other' ? `整張看起來是${whole.candidates[0].cls.zh.replace(/（.*/, '')}，沒有找到明顯的蟲或蟲卵。` : '沒有找到明顯的蟲或蟲卵。');
      }
      setTargets(touched.current ? [] : t);
    })().catch(e => { console.error(e); if (!stop) setTargets([]); });
    return () => { stop = true; };
  }, [photo, meta]);

  const show = async (view: View) => {
    const next = [...views, view];
    setSimilar(await similarPhotos(next));
    setViews(next); setSource(photo); setPhoto(null);
    setTimeout(() => results.current?.focus(), 0);
  };
  const circleAgain = () => { if (!source) return; manual.current = true; setViews(v => v.slice(0, -1)); setFeatures([]); setPhoto(source); };

  const run = async () => {
    if (!crop.current || busy) return;
    setBusy(true); stopLooking.current();
    try {
      const { canvas, side, sharp } = crop.current();
      await show(await readView(canvas, side, sharp));
    } catch (e) {
      console.error(e); toast.error('辨識失敗，請再試一次。');
    } finally { setBusy(false); }
  };
  const pick = async (t: Square) => {
    if (busy || !photo) return;
    setBusy(true);
    try { await show(await readFound(t)); } catch (e) { console.error(e); toast.error('辨識失敗，請再試一次。'); } finally { setBusy(false); }
  };
  const drop = async (i: number) => {
    const next = views.filter((_, k) => k !== i);
    setSimilar(next.length ? await similarPhotos(next) : null); setViews(next);
  };
  const reset = () => { setViews([]); setSimilar(null); setPhoto(null); setSource(null); setLength(''); setFeatures([]); };

  const um = Number(length);
  const guess = estimate(views, objective);
  const probs = useMemo(() => views.length ? average(views.map(v => v.probs)) : null, [views]);
  const result = useMemo(() => meta && probs
    ? rank(probs, meta, { specimen, length: um > 0 ? measured(um) : guess, stage: average(views.map(v => v.stage)), features, cosine: similar?.best }) : null, [meta, probs, specimen, um, guess?.[0], features, similar]);
  const asked = useMemo(() => meta && probs ? askFeatures(probs, meta) : [], [meta, probs]);
  const toggle = (f: string) => setFeatures(list => list.includes(f) ? list.filter(x => x !== f) : [...list, f]);
  const stage = useMemo(() => {
    if (!meta || !views.length) return -1;
    const p = average(views.map(v => v.stage)), i = p.indexOf(Math.max(...p));
    return p[i] >= 0.6 ? i : -1;
  }, [meta, views]);

  return (
    <div className="max-w-5xl">
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink flex items-center gap-2"><ScanSearch size={30} aria-hidden="true" />影像辨識</h1>
      <p className="mt-1 text-[14px] text-slate-500">上傳或拍一張照片，列出最像的蟲種和相似度，再對照圖庫照片和形態特徵。</p>
      <p className="mt-2 flex items-start gap-1.5 text-[13px] text-slate-500"><ShieldCheck size={15} className="mt-0.5 shrink-0" aria-hidden="true" />照片預設只在你的裝置上分析，不會上傳。結果不夠確定時，你可以按按鈕，把圈選的那一塊傳給外部 AI 再確認。結果供練習參考，不能當作檢驗報告。</p>

      {loadError && <div role="alert" className="mt-4 card p-4 text-[14px] text-rose-500">{loadError}<button onClick={start} className="btn btn-secondary h-9 ml-3">重試</button></div>}

      {photo && targets && targets.length > 0 ? (
        <section className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]" aria-label="選擇目標">
          <div className="card p-3 sm:p-4 max-w-[640px] self-start"><TargetPicker photo={photo} field={field} targets={targets} disabled={busy} onPick={pick} /></div>
          <div className="flex flex-col gap-3">
            <h2 role="status" className="font-bold text-ink text-[17px]">{targets.length > 1 ? `找到 ${targets.length} 個可能的目標，點一個來辨識` : '是這一個嗎？點一下來辨識'}</h2>
            <p className="text-[14px] leading-relaxed text-slate-500">號碼越小，越像寄生蟲。</p>
            {busy && <p className="flex items-center gap-2 text-[14px] text-slate-500"><Loader2 size={16} className="animate-spin" aria-hidden="true" />辨識中…</p>}
            <button onClick={() => setTargets([])} disabled={busy} className="btn btn-secondary h-11"><Lasso size={16} />都不是，我自己圈</button>
            <button onClick={() => setPhoto(null)} disabled={busy} className="btn btn-quiet h-11">{views.length ? '取消' : '換一張照片'}</button>
          </div>
        </section>
      ) : photo ? (
        <section className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]" aria-label="取景">
          <div className="card p-3 sm:p-4 max-w-[560px]"><PhotoFramer image={photo} cropRef={crop} onTouch={() => { touched.current = true; }} /></div>
          <div className="flex flex-col gap-3">
            <h2 className="font-bold text-ink text-[17px]">圈出要辨識的那一隻</h2>
            <p className="text-[14px] leading-relaxed text-slate-500">在照片上沿著蟲體或蟲卵畫一圈，畫面會自動放大到那裡。一次圈一隻，圈完可以再移動或縮放。</p>
            {meta && <div role="status" className="text-[14px] leading-relaxed text-slate-500">
              {busy ? null : targets === null ? <span className="flex items-center gap-2"><Loader2 size={16} className="animate-spin" aria-hidden="true" />正在找照片裡的目標，也可以自己先圈</span>
                : <span className="text-ink">{hint ? `${hint}如果你看到可疑的東西，請把它圈出來。` : '圈好之後按「開始辨識」。'}</span>}
            </div>}
            <button onClick={run} disabled={busy || !meta} className="btn btn-primary h-12">
              {busy ? <><Loader2 size={18} className="animate-spin" />辨識中…</> : meta ? <><ScanSearch size={18} />開始辨識</> : <><Loader2 size={18} className="animate-spin" />模型下載中 {Math.round(progress * 100)}%</>}
            </button>
            <button onClick={() => setPhoto(null)} disabled={busy} className="btn btn-secondary h-11">{views.length ? '取消' : '換一張照片'}</button>
          </div>
        </section>
      ) : views.length === 0 ? (
        <section className="mt-5" aria-label="選擇照片">
          <div onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]); }}
            className={`card border-dashed border-2 p-8 md:p-12 text-center ${drag ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-tint)]' : ''}`}>
            <ImagePlus size={36} className="mx-auto text-brand-primary" aria-hidden="true" />
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button onClick={() => picker.current?.click()} className="btn btn-primary h-12"><Upload size={18} />上傳照片</button>
              <button onClick={() => setCamera(true)} className="btn btn-secondary h-12"><Camera size={18} />用相機拍</button>
            </div>
            <p className="mt-3 text-[13px] text-slate-500">也可以把圖片拖進來，或直接貼上。</p>
            {!meta && !loadError && <p role="status" className="mt-3 text-[13px] text-slate-500">辨識模型下載中 {Math.round(progress * 100)}%，第一次使用需要一點時間。</p>}
          </div>
          <div className="card mt-4 p-4">
            <h2 className="font-bold text-ink text-[15px]">先說明這張玻片，答案會更準</h2>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <SpecimenPicker value={specimen} onChange={setSpecimen} />
              {specimen !== 'worm' && <Objective value={objective} onChange={setObjective} />}
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-slate-500">{specimen === 'worm' ? '瓶裝標本請貼近玻璃拍、避開反光，讓蟲體占滿畫面。看得到頭節或節片的話，另外拍一張。' : '選了倍率，系統會用圓形視野估算大小，所以拍的時候請讓整個圓入鏡。不知道就留在「不確定」。'}</p></div>
          <PhotoTips />
        </section>
      ) : null}

      {result && meta && !photo && (
        <div ref={results} tabIndex={-1} className="mt-5 grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] scroll-mt-32 focus:outline-none" aria-label="辨識結果">
          {/* On phones the answer comes right after a small photo; the clues follow it. */}
            <div className="card p-3 self-start">
              <img src={views[views.length - 1].thumb} alt="你的照片" className="aspect-square w-full max-lg:w-40 max-lg:mx-auto rounded-lg object-cover" />
              {views.length > 1 && <ul className="mt-2 grid grid-cols-5 gap-1.5">{views.map((v, i) => (
                <li key={i} className="relative"><img src={v.thumb} alt={`第 ${i + 1} 張`} className="aspect-square w-full rounded-md object-cover" />
                  <button onClick={() => drop(i)} aria-label={`移除第 ${i + 1} 張`} className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-surface border border-[var(--ui-line)] text-ink"><X size={13} /></button></li>))}</ul>}
              {views.length < MAX_VIEWS && <div className="mt-3 flex gap-2">
                <button onClick={() => picker.current?.click()} className="btn btn-secondary h-10 flex-1"><Plus size={16} />同一隻再加一張</button>
                <button onClick={() => setCamera(true)} className="btn btn-secondary h-10 w-11 px-0" aria-label="同一隻再拍一張"><Camera size={16} /></button></div>}
              {source && <button onClick={circleAgain} className="btn btn-secondary h-10 w-full mt-2"><Lasso size={16} />位置不對，重新圈選</button>}
              <button onClick={reset} className="btn btn-quiet w-full mt-1"><RotateCcw size={16} />辨識另一隻</button>
            </div>
            <fieldset className="card p-4 self-start max-lg:order-last">
              <legend className="float-left mb-2 w-full font-bold text-ink text-[15px]">補充線索，縮小範圍</legend>
              <div className="clear-both"><SpecimenPicker value={specimen} onChange={setSpecimen} /></div>
              {specimen !== 'worm' && <div className="mt-4"><Objective value={objective} onChange={setObjective} /></div>}
              {specimen !== 'worm' && objective && views.length > 0 && <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{guess ? `用圓形視野估算，目標約 ${Math.round(guess[0])}–${Math.round(guess[1])} µm。大小差太多的蟲種會往後排。` : '照片裡看不到視野的圓形邊緣，估不出大小。拍的時候請讓整個圓入鏡。'}</p>}
              {specimen !== 'worm' && <>
              <label className="mt-4 block text-[14px] text-ink">量到的長度（µm）
                <input value={length} onChange={e => setLength(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="例如 60"
                  className="mt-1 h-11 w-full rounded-lg border border-[var(--ui-field)] bg-surface px-3 text-[15px] text-ink focus:outline-2 focus:outline-brand-primary" /></label>
              <p className="mt-1 text-[13px] text-slate-500">用目鏡測微尺量長軸，不知道可以留空。</p>
              </>}
              {asked.length > 0 && (features.length > 0 || result.candidates[0].similarity < 0.9) && <div role="group" aria-label="看到的特徵" className="mt-4">
                <p className="text-[14px] text-ink">照片裡看得到這些嗎？看到的才點</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">{[...new Set([...asked, ...features])].map(f => <button key={f} type="button" className="chip" aria-pressed={features.includes(f)} onClick={() => toggle(f)}>{f}</button>)}</div>
              </div>}
            </fieldset>
          <Results result={result} views={views} stage={stage} features={features} meta={meta} similar={similar} eggs={compare?.eggs || []} um={um > 0 ? um : null} byId={byId} onSpecimen={specimen === null ? setSpecimen : null} onToggle={toggle} specimen={specimen} />
        </div>
      )}

      {meta && <Accuracy meta={meta} />}
      <input ref={picker} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={e => { take(e.target.files?.[0]); e.target.value = ''; }} />
      {camera && <CameraDialog onClose={() => setCamera(false)} onPhoto={c => { setCamera(false); setPhoto(c); }} />}
    </div>
  );
}

/** The whole eyepiece field with a numbered ring on every target; a tap reads that one. */
function TargetPicker({ photo, field, targets, disabled, onPick }: { photo: HTMLCanvasElement; field: Field | null; targets: Square[]; disabled: boolean; onPick: (t: Square) => void }) {
  const x = field ? Math.max(0, field.x - field.radius) : 0, y = field ? Math.max(0, field.y - field.radius) : 0;
  const w = field ? Math.min(photo.width, field.x + field.radius) - x : photo.width, h = field ? Math.min(photo.height, field.y + field.radius) - y : photo.height;
  const url = useMemo(() => {
    const c = document.createElement('canvas'), k = Math.min(1, 1200 / Math.max(w, h));
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(photo, x, y, w, h, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  }, [photo, x, y, w, h]);
  return (
    <div className="relative overflow-hidden rounded-xl">
      <img src={url} alt="你的照片" className="block w-full" />
      {targets.map((t, i) => (
        <button key={i} type="button" disabled={disabled} onClick={() => onPick(t)} aria-label={`辨識目標 ${i + 1}`}
          className="absolute grid aspect-square min-w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[#FFFFFF] shadow-[0_0_0_2px_#0F172A,inset_0_0_0_2px_#0F172A] focus-visible:outline-3 focus-visible:outline-brand-primary"
          style={{ left: `${(t.x + t.size / 2 - x) / w * 100}%`, top: `${(t.y + t.size / 2 - y) / h * 100}%`, width: `${t.size / w * 100}%`, zIndex: 1 + targets.filter(o => o.size > t.size).length }}>
          <span aria-hidden="true" className="pointer-events-none absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-[#0F172A] text-[13px] font-bold text-[#FFFFFF]">{i + 1}</span>
        </button>))}
    </div>
  );
}

function SpecimenPicker({ value, onChange }: { value: Specimen | null; onChange: (v: Specimen | null) => void }) {
  return (
    <div role="group" aria-label="檢體">
      <p className="text-[14px] text-ink">檢體</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{SPECIMENS.map(s => <button key={s.label} type="button" className="chip" aria-pressed={value === s.id} onClick={() => onChange(s.id)}>{s.label}</button>)}</div>
    </div>
  );
}

function Objective({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div role="group" aria-label="物鏡倍率">
      <p className="text-[14px] text-ink">物鏡倍率</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{[null, ...OBJECTIVES].map(x => <button key={x ?? 0} type="button" className="chip" aria-pressed={value === x} onClick={() => onChange(x)}>{x === null ? '不確定' : x === 100 ? '100×（油鏡）' : `${x}×`}</button>)}</div>
    </div>
  );
}

function PhotoTips() {
  return (
    <ul className="mt-4 grid gap-3 sm:grid-cols-3 text-[14px] leading-relaxed text-slate-500">
      <li className="card p-4"><b className="block text-ink">對焦在蟲卵的外殼</b>手機鏡頭貼近目鏡，視野變成完整的圓再拍。</li>
      <li className="card p-4"><b className="block text-ink">換成看得到構造的倍率</b>蟲卵用 10× 或 40× 物鏡，原蟲和血片用油鏡。</li>
      <li className="card p-4"><b className="block text-ink">同一隻多拍幾張</b>換個焦距或角度，最多可以合併 5 張一起判斷。</li>
    </ul>
  );
}

const VERDICT = {
  likely: { title: '可能是', tone: 'text-[var(--learn-key)]' },
  match: { title: '最像的是', tone: 'text-[var(--learn-key)]' },
  candidates: { title: '不夠確定，可能是下面幾種', tone: 'text-amber-500' },
  unknown: { title: '無法判定', tone: 'text-rose-500' },
  none: { title: '這不像寄生蟲', tone: 'text-ink' },
} as const;

function Results({ specimen, result, views, stage, features, meta, similar, eggs, um, byId, onSpecimen, onToggle }: { specimen: Specimen | null; onToggle: (feature: string) => void; onSpecimen: ((v: Specimen | null) => void) | null; result: NonNullable<ReturnType<typeof rank>>; views: View[]; stage: number; features: string[]; meta: IdentifyMeta; similar: { all: Similar[] } | null; eggs: EggSize[]; um: number | null; byId: ReturnType<typeof useLearn>['byId'] }) {
  const [open, setOpen] = useState(0);
  const [told, setTold] = useState<Told | null>(null);
  const last = views[views.length - 1];
  // One answer: what the outside model said is folded into the result, for as long as it is about the photo on show.
  const site = result.candidates.filter(c => c.cls.kind === 'parasite').slice(0, 3).map(c => c.cls.key);
  const fits = (key: string) => !specimen || !!meta.classes.find(c => c.key === key)?.specimens.includes(specimen);
  const settled = told && told.image === last.sharp && result.verdict !== 'match' ? settle(site, told, fits) : null;
  const top = useMemo(() => {
    if (!settled) return result.candidates;
    const order = [...new Set([settled.key, ...(told!.parasite ? told!.compared?.ranking ?? told!.first : []).filter(fits), ...site])].slice(0, 3);
    return order.map(key => { const index = meta.classes.findIndex(c => c.key === key); return result.candidates.find(c => c.index === index) ?? { cls: meta.classes[index], index, similarity: 0 }; });
  }, [result, told, settled?.key, specimen]);
  const answered = !!settled || result.verdict === 'match' || result.verdict === 'likely' || result.verdict === 'candidates';
  const named = result.verdict === 'match' || result.verdict === 'likely';
  const rival = settled ? (settled.level === 'both' ? undefined : top[1]) : result.verdict === 'likely' ? top.slice(1).find(c => c.cls.kind === 'parasite' && c.similarity >= 0.03) : undefined;
  useEffect(() => setOpen(answered ? 0 : -1), [result, answered, settled?.key]);
  const pair = top.filter(c => c.cls.species && (settled || c.similarity >= 0.03)).slice(0, 2);
  const v = VERDICT[result.verdict];
  return (
    <section aria-live="polite" className="min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2">
      {settled ? <>
        <h2 className={`font-display text-2xl font-bold ${settled.level === 'open' ? 'text-amber-500' : 'text-[var(--learn-key)]'}`}>{settled.level === 'both' ? '最可能是 ' : settled.level === 'checked' ? '可能是 ' : '還不能確定，目前較像 '}<Name c={top[0]} /></h2>
        <p className="mt-1 text-[14px] leading-relaxed text-slate-500">{settled.level === 'both' ? '把握較高，但仍可能一起看錯，請對照下面的特徵。' : settled.level === 'checked' ? '把握中等，請對照下面的特徵再決定。' : '先不要當成答案。換個焦距或倍率再加一張，或補上檢體和大小，會比較好判斷。'}</p>
        <HowSettled told={told!} settled={settled} classes={meta.classes} />
      </> : <h2 className={`font-display text-2xl font-bold ${v.tone}`}>{v.title}{named && <>{' '}<Name c={top[0]} />（{percent(top[0].similarity)}）</>}{rival && <span className="block text-[17px] text-ink">請和{rival.cls.zh}比較，再決定</span>}</h2>}
      {!settled && result.verdict === 'unknown' && <p className="mt-1 text-[14px] leading-relaxed text-slate-500">這張照片和圖庫裡的都不夠像。請把目標放大到填滿圓圈、重新對焦，或再加一張。</p>}
      {!settled && result.verdict === 'none' && <p className="mt-1 text-[14px] leading-relaxed text-slate-500">{top[0].cls.kind === 'other' ? <>圈到的地方比較像<b className="text-ink">{top[0].cls.zh}</b>（{percent(top[0].similarity)}）。</> : '圈到的地方比較像血球、雜質或其他東西。'}如果你要看的是旁邊的東西，請重新圈選。</p>}
      {result.verdict !== 'match' && result.verdict !== 'none' && Math.max(...views.map(v => v.pixels)) < FEW_PIXELS && <p className="mt-1 text-[14px] leading-relaxed text-slate-500">目標在照片裡只有約 {Math.round(Math.max(...views.map(v => v.pixels)))} 像素寬，細節不夠。把手機鏡頭放大 2 到 3 倍，或用原始檔上傳，通常會更準。</p>}
      {result.verdict !== 'match' && result.verdict !== 'none' && onSpecimen && <div className="card mt-3 p-3">
        <p className="mb-2 text-[14px] text-ink">告訴我這是哪一種檢體，可以先排除不會出現的蟲。</p>
        <div role="group" aria-label="這是哪一種檢體" className="flex flex-wrap gap-1.5">{SPECIMENS.filter(s => s.id).map(s => <button key={s.label} type="button" className="chip" onClick={() => onSpecimen(s.id)}>{s.label}</button>)}</div></div>}
      {!settled && result.verdict === 'candidates' && result.group && <p className="mt-1 text-[14px] text-slate-500">以大類來看，比較像{result.group.name}（{percent(result.group.similarity)}）。</p>}
      {!settled && result.wholeWorm && result.verdict === 'candidates' && <p className="mt-1 text-[14px] leading-relaxed text-slate-500">整隻蟲體的外形常常很像，只看外觀不容易分到種，所以只列候選。再加一張頭端、尾端或節片的近照，會比較好分。</p>}
      {!settled && result.scarce && result.verdict === 'candidates' && <p className="mt-1 text-[14px] leading-relaxed text-slate-500">最接近的是<b className="text-ink">{top[0].cls.zh}</b>，但這一種的訓練照片太少（{top[0].cls.photos} 張），所以只列候選，請對照特徵再確認。</p>}
      {result.verdict !== 'match' && !settled && <AskOutside key={last.sharp} image={last.sharp} ours={site} reading={last} onTold={setTold} />}
      {stage >= 0 && answered && top[0].cls.kind === 'parasite' && <p className="mt-1 text-[14px] text-slate-500">看起來是{meta.stages[stage]}。</p>}
      {rival && <Versus a={top[0]} b={rival} stage={stage} features={features} onToggle={onToggle} />}
      {React.createElement(answered ? 'div' : 'details', { className: 'mt-4' }, <>
      {!answered && <summary className="cursor-pointer text-[14px] text-slate-500">仍想看相對最接近的幾種（不是答案）</summary>}
      <ol className={`flex flex-col gap-3 ${answered ? '' : 'mt-3'}`}>
        {top.map((c, i) => (
          <li key={c.cls.key} className="card overflow-hidden">
            <button onClick={() => setOpen(o => o === i ? -1 : i)} aria-expanded={open === i} className="flex w-full items-center gap-3 p-4 text-left">
              {portraitOfClass(c.cls) && <img src={portraitSrc(portraitOfClass(c.cls)!.id)} alt="" draggable={false} className="h-16 w-16 shrink-0 object-contain" />}
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[17px] font-bold text-ink"><Name c={c} />{!settled && <>（{percent(c.similarity)}）</>}</span>
                  <span className="shrink-0 text-[12.5px] text-slate-500">{c.cls.group}</span>
                </span>
                {c.cls.latin && <i className="sci block text-[13.5px] text-slate-500">{c.cls.latin}</i>}
                {!settled && <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-[var(--ui-surface-3)]"><span className="block h-full rounded-full bg-[var(--ui-accent)]" style={{ width: `${Math.max(1, c.similarity * 100)}%` }} /></span>}
              </span>
              <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-slate-500 transition-transform ${open === i ? 'rotate-180' : ''}`} />
            </button>
            {open === i && <Detail c={c} stage={stage} rival={top.find(o => o !== c && o.cls.kind === 'parasite' && (settled || o.similarity >= 0.03))} views={views} meta={meta} features={features} similar={similar} eggs={eggs} um={um} hasPage={!!c.cls.species && byId.has(c.cls.species)} />}
          </li>
        ))}
      </ol></>)}
      {answered && pair.length === 2 && pair[0].cls.species !== pair[1].cls.species && <Link to={`/learn/compare?tool=side&a=${pair[0].cls.species}&b=${pair[1].cls.species}`} className="btn btn-secondary h-11 mt-4"><ArrowLeftRight size={16} />並排比較前兩種</Link>}
      {!settled && <p className="mt-4 flex items-start gap-1.5 text-[13px] leading-relaxed text-slate-500"><Info size={15} className="mt-0.5 shrink-0" aria-hidden="true" />相似度是和其他 {meta.classes.length - 1} 類相比的結果，加總為 100%，不等於答對的機率。</p>}
    </section>
  );
}

/** The two likeliest species side by side, so the person can settle it by what they see. A ticked feature ranks them again. */
function Versus({ a, b, stage, features, onToggle }: { a: Candidate; b: Candidate; stage: number; features: string[]; onToggle: (feature: string) => void }) {
  const { compare } = useLearn();
  const apart = tellApart(a.cls, b.cls, stage);
  const notes = (compare?.pairs || []).filter(p => a.cls.species && b.cls.species && ((p.aSpecies.includes(a.cls.species) && p.bSpecies.includes(b.cls.species)) || (p.aSpecies.includes(b.cls.species) && p.bSpecies.includes(a.cls.species)))).slice(0, 2);
  if (!apart.a.length && !apart.b.length && !notes.length) return null;
  return (
    <div className="card mt-4 p-4" role="group" aria-label={`${a.cls.zh}和${b.cls.zh}差在哪裡`}>
      <h3 className="text-[15px] font-bold text-ink">差在哪裡？看到哪一個就點哪一個</h3>
      <div className="mt-3 grid grid-cols-2 gap-3">{([[a, apart.a], [b, apart.b]] as const).map(([c, list]) => (
        <div key={c.cls.key} className="min-w-0">
          <p className="text-[14px] font-bold text-ink">{c.cls.zh}</p>
          {list.length > 0 ? <div className="mt-1.5 flex flex-wrap gap-1.5">{list.map(f => <button key={f} type="button" className="chip" aria-pressed={features.includes(f)} onClick={() => onToggle(f)}>{f}</button>)}</div>
            : <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">沒有另一種缺少的明顯特徵，請對照下面的照片。</p>}
        </div>))}</div>
      {notes.length > 0 && <ul className="mt-3 flex flex-col gap-1.5 text-[14px] leading-relaxed text-slate-400">{notes.map((p, i) => <li key={i}><b className="text-ink"><Sci text={p.a} /> vs <Sci text={p.b} /></b>：<Sci text={p.diff} /></li>)}</ul>}
    </div>
  );
}

const Name = ({ c }: { c: Candidate }) => <>{c.cls.zh}</>;

function Detail({ c, stage, rival, views, meta, features, similar, eggs, um, hasPage }: { c: Candidate; stage: number; rival?: Candidate; views: View[]; meta: IdentifyMeta; features: string[]; similar: { all: Similar[] } | null; eggs: EggSize[]; um: number | null; hasPage: boolean }) {
  const { data: doc } = useAsync(() => c.cls.species ? getSpecies(c.cls.species) : Promise.resolve(null), [c.cls.species]);
  const photos = (similar?.all || []).filter(s => s.cls === c.index && s.file).slice(0, 4);
  const sizes = eggs.filter(e => e.species === c.cls.species);
  const facts = Object.entries(doc?.quick || {}).filter(([k]) => /辨識|形態|檢體|診斷/.test(k)).slice(0, 3);
  const read = readFeatures(c.cls, average(views.map(v => v.attr)), meta, stage);
  const apart = rival ? read.seen.filter(f => !rival.cls.features.includes(f)) : [];
  const last = views[views.length - 1];
  return (
    <div className="border-t border-[var(--ui-line-3)] p-4">
      {c.cls.kind === 'parasite' && <div className="mb-4">
        <h3 className="text-[14px] font-bold text-ink">判斷依據</h3>
        <div className="mt-2 flex gap-4">
          <figure className="w-28 shrink-0 sm:w-32"><LookedAt view={last} cls={c.index} count={meta.classes.length} /><figcaption className="mt-1 text-[12px] text-slate-500">亮的地方是網站模型主要看的位置</figcaption></figure>
          <div className="min-w-0 flex-1 text-[14px] leading-relaxed">
            {read.seen.length > 0 ? <><p className="text-ink">在照片裡判讀到：</p>
              <ul className="mt-1 flex flex-col gap-0.5">{read.seen.map(f => <li key={f} className="flex gap-1.5 text-ink"><Check size={16} className="mt-1 shrink-0 text-[var(--learn-key)]" aria-hidden="true" />{f}</li>)}</ul></>
              : <p className="text-ink">{c.similarity < 0.1 ? '網站模型沒有判讀到支持這一種的特徵，請自己核對。' : '沒有判讀到明確的特徵，主要是整體外觀和圖庫照片相似，請自己核對。'}</p>}
            {rival && apart.length > 0 && <p className="mt-2 text-slate-500">和{rival.cls.zh}的差別：{apart.slice(0, 3).join('、')}。</p>}
            {read.unclear.length > 0 && <p className="mt-2 text-slate-500">請自己確認：{read.unclear.slice(0, 5).join('、')}。</p>}
          </div>
        </div>
      </div>}
      {photos.length > 0 && <>
        <h3 className="text-[14px] font-bold text-ink">圖庫裡最像的照片</h3>
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{photos.map(p => <li key={p.file}>{p.file.startsWith('ref/')
          ? <img src={shippedPhoto(p.file)} alt={`${c.cls.zh}參考照片`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
          : <SecureImage file={p.file} alt={`${c.cls.zh}圖庫照片`} fit="cover" className="aspect-square rounded-lg" />}
          {p.page ? <a href={p.page} target="_blank" rel="noreferrer" title={p.credit} className="mt-1 block truncate text-[11.5px] text-slate-500 underline underline-offset-2">{p.credit}</a>
            : <span className="mt-1 block truncate text-[11.5px] text-slate-500" title={p.credit}>{p.credit}</span>}</li>)}</ul>
      </>}
      {(facts.length > 0 || sizes.length > 0) && <h3 className="mt-4 text-[14px] font-bold text-ink">對照這些特徵</h3>}
      <dl className="mt-1 flex flex-col gap-1.5 text-[14px] leading-relaxed">
        {facts.map(([k, v]) => <div key={k}><dt className="inline font-bold text-slate-400">{k}：</dt><dd className="inline text-slate-400"><Sci text={String(v)} /></dd></div>)}
        {sizes.map(e => <div key={e.name}><dt className="inline font-bold text-slate-400">{e.name}：</dt><dd className="inline text-slate-400">長 {range(e.length)} µm{e.width ? `，寬 ${range(e.width)} µm` : ''}{e.note ? `，${e.note}` : ''}
          {um && <b className={um >= e.length[0] * .85 && um <= e.length[1] * 1.15 ? 'text-[var(--learn-key)]' : 'text-rose-500'}>{um >= e.length[0] * .85 && um <= e.length[1] * 1.15 ? '（和你量的相符）' : '（和你量的不符）'}</b>}</dd></div>)}
      </dl>
      {c.cls.kind === 'parasite' && c.cls.photos < meta.fewPhotos && <p className="mt-3 text-[13px] text-amber-500">這一種只有 {c.cls.photos} 張訓練照片，結果比較不可靠，請務必核對特徵。</p>}
      {hasPage && <Link to={`/learn/s/${c.cls.species}`} className="btn btn-secondary h-10 mt-4">看{c.cls.zh}的完整筆記</Link>}
    </div>
  );
}

/** The crop, dimmed wherever the model found nothing that speaks for this class. */
function LookedAt({ view, cls, count }: { view: View; cls: number; count: number }) {
  const mask = useMemo(() => {
    const n = Math.round(Math.sqrt(view.cells.length / count));
    const v = Array.from({ length: n * n }, (_, i) => view.cells[i * count + cls]);
    const lo = Math.min(...v), hi = Math.max(...v);
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d')!, img = g.createImageData(n, n);
    v.forEach((x, i) => { img.data[i * 4 + 3] = Math.round(190 * (1 - (x - lo) / (hi - lo || 1))); });
    g.putImageData(img, 0, 0);
    return c.toDataURL();
  }, [view, cls, count]);
  return <div className="relative aspect-square overflow-hidden rounded-lg"><img src={view.thumb} alt="你圈的地方" className="h-full w-full object-cover" /><img src={mask} alt="" className="absolute inset-0 h-full w-full" /></div>;
}

function Accuracy({ meta }: { meta: IdentifyMeta }) {
  const groups = [...new Set(meta.classes.map(c => c.group))].map(name => ({ name, list: meta.classes.filter(c => c.group === name) }));
  return (
    <details className="mt-8 card p-4">
      <summary className="cursor-pointer font-bold text-ink text-[15px]">能認哪些、準確度多少（{meta.classes.filter(c => c.kind === 'parasite').length} 類寄生蟲與病媒）</summary>
      <p className="mt-2 text-[14px] leading-relaxed text-slate-500">用 {meta.overall.tested.toLocaleString()} 張沒拿來訓練的寄生蟲照片測試：第一名答對 {percent(meta.overall.top1)}，前三名含正解 {percent(meta.overall.top3)}。顯示「最像的是」時，答對 {percent(meta.overall.sureAccuracy)}（約佔 {percent(meta.overall.sureShare)} 的照片）；顯示「可能是」時，答對 {percent(meta.overall.likelyAccuracy)}（約佔 {percent(meta.overall.likelyShare)}）。整隻蟲體，以及訓練照片不到 {meta.fewPhotos} 張的蟲種，只列候選，不會顯示「最像的是」。測試照片大多拍得清楚，用自己的手機拍，準確度通常會更低。</p>
      <div className="mt-3 max-h-[420px] overflow-auto"><table className="w-full text-[13.5px]">
        <thead className="sticky top-0 bg-surface text-left text-slate-500"><tr><th className="py-2 pr-3">類別</th><th className="py-2 pr-3 text-right">訓練照片</th><th className="py-2 pr-3 text-right">測試張數</th><th className="py-2 pr-3 text-right">第一名答對</th><th className="py-2 text-right">前三名含正解</th></tr></thead>
        {groups.map(g => <tbody key={g.name}><tr><th colSpan={5} scope="rowgroup" className="border-t border-[var(--ui-line)] pt-3 pb-1 text-left font-bold text-brand-primary">{g.name}</th></tr>
          {g.list.map(c => <tr key={c.key} className="border-t border-[var(--ui-line-3)] text-ink"><td className="py-1.5 pr-3">{c.zh}</td><td className="py-1.5 pr-3 text-right tnum">{c.photos}</td><td className="py-1.5 pr-3 text-right tnum">{c.tested}</td><td className="py-1.5 pr-3 text-right tnum">{c.tested ? `${c.top1} 張` : '—'}</td><td className="py-1.5 text-right tnum">{c.tested ? `${c.top3} 張` : '—'}</td></tr>)}</tbody>)}
      </table></div>
    </details>
  );
}
