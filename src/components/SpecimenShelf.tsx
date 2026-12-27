// The chapters as a row of drawings.
import React from 'react';
import { Link } from 'react-router-dom';
import Drawing from './Drawing';
import { FIGURES } from '../lab/art';
import type { LearnIndex } from '../learn/types';

export default function SpecimenShelf({ index }: { index: LearnIndex }) {
  return (
    <ul className="specimen-shelf" aria-label="11 個章節">
      {index.units.map((u, i) => (
        <li key={u.id}>
          <Link to={`/learn/u/${u.id}`}>
            <span className="specimen"><Drawing unit={u.id} title={FIGURES[u.id]?.zh} /></span>
            <span className="specimen-label"><b className="tnum">{i + 1}</b><span>{u.title}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
