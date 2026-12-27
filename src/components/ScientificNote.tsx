import React, { useState } from 'react';
import { ScientificText } from './ScientificText';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { parseNote } from '../lib/noteFormat';

interface ScientificNoteProps {
  note: string;
  className?: string;
  initialLines?: number;
}

export const ScientificNote: React.FC<ScientificNoteProps> = ({ 
  note, 
  className = "", 
  initialLines = 2 
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!note) return null;

  const blocks = parseNote(note);
  const segments = blocks; // used for the expand/collapse count below

  const renderText = (text: string) => <ScientificText text={text} />;

  return (
    <div className={`relative ${className}`}>
      {/* Explanation Header Badge */}
      <div className="flex items-center gap-1.5 mb-1.5 opacity-80">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
        <span className="text-xs tracking-wider font-extrabold text-emerald-400">備註</span>
      </div>

      {/* Structured Content Container */}
      <div className={`relative transition-all duration-300 ease-in-out ${isExpanded ? 'max-h-[3000px]' : 'max-h-[4.6rem] overflow-hidden'}`}>
        <div className="space-y-1.5 text-[13px] leading-relaxed text-slate-300">
          {blocks.map((b, idx) => {
            if (b.kind === 'title') {
              return <div key={idx} className="font-bold text-white text-[14px]">{renderText(b.text)}</div>;
            }
            if (b.kind === 'heading') {
              return (
                <div key={idx} className={`font-bold text-emerald-400 pt-1.5 first:pt-0 ${b.level === 2 ? 'pl-5' : ''}`}>
                  {renderText(b.text)}
                </div>
              );
            }
            const indent = b.level === 2 ? 'pl-5' : b.level === 1 ? 'pl-1' : '';
            const bullet = b.mark ?? (b.level === 1 ? '•' : b.level === 2 ? '◦' : '');
            return (
              <div key={idx} className={`flex items-baseline gap-1.5 ${indent}`}>
                {bullet && <span className="shrink-0 min-w-[1em] text-emerald-500 font-semibold select-none">{bullet}</span>}
                <span className="flex-1">
                  {b.label && <span className="font-bold text-white mr-1">{b.label}：</span>}
                  {renderText(b.text)}
                </span>
              </div>
            );
          })}
        </div>

        {/* Subtle gradient fade-out overlay when collapsed */}
        {!isExpanded && segments.length > 2 && (
          <div className="absolute bottom-0 left-0 right-0 h-4 bg-gradient-to-t from-slate-900/10 to-transparent pointer-events-none" />
        )}
      </div>

      {/* Expand/Collapse Button */}
      {segments.length > 2 && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsExpanded(!isExpanded);
          }}
          className="mt-1 flex items-center gap-1 text-xs font-bold text-emerald-500 hover:text-emerald-400 uppercase tracking-tighter transition-colors"
        >
          {isExpanded ? (
            <>
              <ChevronUp size={10} />
              收起詳細
            </>
          ) : (
            <>
              <ChevronDown size={10} />
              展開完整詳解
            </>
          )}
        </button>
      )}
    </div>
  );
};
