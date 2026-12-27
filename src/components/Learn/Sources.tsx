import React from 'react';
import { useLearn } from '../../learn/context';

export default function Sources() {
  const { index } = useLearn();
  if (!index) return null;
  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink">參考資料與圖片來源</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-400">圖片下方附有出處。作答時會隱藏可能提示答案的標題，交卷後可查閱詳細資料。</p>
      {<a className="btn btn-primary mt-4" href="#/learn/gallery">逐圖查詢作者、圖譜頁碼與授權 →</a>}
      <p className="mt-3 text-sm text-slate-500">列表縮圖依比例縮放。管理員後續上傳的圖片會另存為 WebP。</p>
      <ul className="mt-6 flex flex-col gap-3">
        {(Object.entries(index.sources) as [string, import('../../learn/types').SourceInfo][]).map(([k, s]) => (
          <li key={k} className="card p-4">
            <p className="font-bold text-ink">{s.label}</p>
            <p className="mt-1 text-[14px] text-slate-400">{s.full}</p>
            <p className="mt-1 text-[13px] text-slate-500">使用方式：{s.license}</p>
            {s.url && <a href={s.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[13px] text-brand-primary underline underline-offset-2 break-all">{s.url}</a>}
          </li>
        ))}
      </ul>
      <h2 className="mt-10 font-display text-2xl font-bold text-ink">文字內容</h2>
      <ul className="mt-3 list-disc pl-5 text-[15px] leading-relaxed text-slate-400 flex flex-col gap-1">
        <li>學習區的文字、表格與詳解：自編筆記</li>
        <li>國考題：醫事檢驗師國考 108–115 年題庫原文與官方答案</li>
        <li>參考教材：Medical Parasitology；Basic Clinical Parasitology；《寄生蟲學圖譜》</li>
      </ul>
      <h2 className="mt-10 font-display text-2xl font-bold text-ink">影像辨識的訓練照片</h2>
      <ul className="mt-3 list-disc pl-5 text-[15px] leading-relaxed text-slate-400 flex flex-col gap-1">
        <li>本站圖庫的照片，出處同上。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://zenodo.org/records/15866298" target="_blank" rel="noopener noreferrer">Chula-ParasiteEgg-11</a>：朱拉隆功大學的蟲卵照片資料集，取用 11 類，每類 200 張。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://www.cdc.gov/dpdx/" target="_blank" rel="noopener noreferrer">CDC DPDx</a>：美國疾病管制與預防中心的寄生蟲照片。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://data.mendeley.com/datasets/725hpzpwzf" target="_blank" rel="noopener noreferrer">ParasitoBank</a>：用手機從目鏡拍的糞便檢體，主要是腸道原蟲（CC BY 4.0）。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://data.mendeley.com/datasets/zpp388m2dd" target="_blank" rel="noopener noreferrer">四種瘧原蟲血片</a>：印尼泗水衛生檢驗所的檢體，用手機拍攝（CC BY 4.0）。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://data.mendeley.com/datasets/38jtn4nzs6" target="_blank" rel="noopener noreferrer">染色寄生蟲與血球</a>：弓蟲、巴貝氏蟲、利什曼原蟲、紅血球與白血球（CC BY 4.0）。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://zenodo.org/records/6467268" target="_blank" rel="noopener noreferrer">埃及血吸蟲卵</a>、<a className="underline underline-offset-2 text-ink" href="https://zenodo.org/records/13843815" target="_blank" rel="noopener noreferrer">土壤傳播線蟲與曼森血吸蟲卵</a>、<a className="underline underline-offset-2 text-ink" href="https://zenodo.org/records/7657731" target="_blank" rel="noopener noreferrer">隱孢子蟲與梨形鞭毛蟲</a>、<a className="underline underline-offset-2 text-ink" href="https://data.mendeley.com/datasets/wbvb4whbks" target="_blank" rel="noopener noreferrer">反芻動物蟲卵</a>（皆為 CC BY 4.0）。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://pmc.ncbi.nlm.nih.gov/" target="_blank" rel="noopener noreferrer">PubMed Central</a> 開放授權論文的附圖：絲蟲、組織線蟲、自由生活阿米巴等照片少的蟲種，只取允許改作的授權，出處列在下方清單。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://www.inaturalist.org/" target="_blank" rel="noopener noreferrer">iNaturalist</a> 與 <a className="underline underline-offset-2 text-ink" href="https://commons.wikimedia.org/" target="_blank" rel="noopener noreferrer">維基共享資源</a>：只取 CC0、CC BY、CC BY-SA 或公有領域的照片。<a className="underline underline-offset-2 text-ink" href={`${import.meta.env.BASE_URL}models/identify/credits.csv`} target="_blank" rel="noopener noreferrer">作者、出處與授權清單</a></li>
      </ul>
      <h2 className="mt-10 font-display text-2xl font-bold text-ink">網站插圖</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-400">首頁的實驗室、顯微鏡、章節圖和 logo 都是為這個網站新畫的，沒有取用別人的圖或照片。插圖依形態特徵繪製，大小沒有照比例，辨識時請以題庫照片為準。</p>
      <h2 className="mt-10 font-display text-2xl font-bold text-ink">延伸閱讀</h2>
      <ul className="mt-3 list-disc pl-5 text-[15px] leading-relaxed text-slate-400 flex flex-col gap-1">
        <li><a className="underline underline-offset-2 text-ink" href="https://www.cdc.gov/dpdx/az.html" target="_blank" rel="noopener noreferrer">CDC DPDx A–Z Index</a>：每種寄生蟲的生活史、形態、診斷與 bench aids。</li>
        <li><a className="underline underline-offset-2 text-ink" href="https://www.cdc.gov/dpdx/diagnosticprocedures/index.html" target="_blank" rel="noopener noreferrer">CDC DPDx Diagnostic Procedures</a>：糞便、血液檢體處理與鑑別圖卡。</li>
        <li>Atlas of Medical Parasitology（韓國寄生蟲學會，atlas.or.kr）：依原蟲、線蟲、吸蟲、絛蟲、節肢動物分類的圖庫。</li>
      </ul>
      <p className="mt-8 text-[13px] text-slate-500">學習區內容僅供學習使用。</p>
    </div>
  );
}
