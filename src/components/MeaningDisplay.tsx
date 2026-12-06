import React from 'react';
import { MeaningEntry } from '../types';
import { getCircledNumber, parseMeaningEntries } from '../utils/meaning';

interface MeaningDisplayProps {
  meaning: string;
  meanings?: MeaningEntry[];
  compact?: boolean;
  centered?: boolean;
}

export const MeaningDisplay: React.FC<MeaningDisplayProps> = ({
  meaning,
  meanings,
  compact = false,
  centered = false,
}) => {
  const list =
    meanings && meanings.length > 0 ? meanings : parseMeaningEntries(meaning);

  if (list.length === 0) {
    return (
      <span className="text-[#5C544B]">{meaning}</span>
    );
  }

  return (
    <div
      className={`flex flex-wrap gap-x-3 gap-y-1 ${
        centered ? 'justify-center text-center' : 'justify-start text-left'
      } ${compact ? 'text-xs sm:text-sm' : 'text-xs sm:text-sm'}`}
    >
      {list.map((entry, idx) => (
        <span
          key={idx}
          className={`inline-flex items-baseline gap-1 leading-snug ${
            entry.isBold
              ? 'font-bold text-[#1F1B18] underline decoration-[#B83B2A]/45 decoration-2 underline-offset-2'
              : 'font-normal text-[#3B332C]'
          }`}
        >
          <span className="text-[#B83B2A] font-semibold shrink-0">
            {getCircledNumber(idx)}
          </span>
          <span>{entry.text}</span>
        </span>
      ))}
    </div>
  );
};
