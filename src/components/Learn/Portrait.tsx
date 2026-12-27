// The parasite's drawing on the cover of its page. Pages that cover several species let the reader pick.
import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FIGURES } from '../../lab/art';
import { portraitSrc, portraitsOf } from '../../lib/portraits';

/** Render with a new key for each page, so that the picture fades in again */
export function SpeciesPortrait({ species, unit }: { species: string; unit: string }) {
  const portraits = portraitsOf(species);
  const [params] = useSearchParams();
  const [picked, setPicked] = useState(params.get('portrait'));
  const portrait = portraits.find(t => t.id === picked) || portraits[0];
  if (!portrait) return null;
  return (
    <div className="plate portrait-side" data-tone={FIGURES[unit]?.tone ?? 'teal'}>
      <img key={portrait.id} className="portrait-in" src={portraitSrc(portrait.id)} alt={`${portrait.zh}的插圖`} width={448} height={448} draggable={false} />
      {portraits.length > 1 && (
        <div className="portrait-pick" role="group" aria-label="換一種">
          {portraits.map(t => <button key={t.id} type="button" aria-pressed={t === portrait} onClick={() => setPicked(t.id)}>{t.zh.replace(/血吸蟲|（.*）/g, '')}</button>)}
        </div>
      )}
      <p>{portrait.cap}</p>
    </div>
  );
}
