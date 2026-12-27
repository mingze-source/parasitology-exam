import React from 'react';

interface ScientificTextProps {
  text: string;
  className?: string;
}

/**
 * Renders text with English/Latin words in italics (standard for scientific names).
 */
export const ScientificText: React.FC<ScientificTextProps> = ({ text, className }) => {
  if (!text) return null;

  // Regex to split by parentheses, slashes, spaces, and hyphens, keeping them
  const parts = text.split(/([(),/\s-]+)/);

  return (
    <span className={className}>
      {parts.map((part, i) => {
        // If it's mainly English characters (Genus species), italicize it
        // We allow dots (e.g. E. histolytica) and hyphens. 
        // Scientific names start with a letter and contain letters, dots or hyphens.
        // We exclude common small punctuation or numbers.
        const isScientific = /^[A-Za-z][A-Za-z.-]+$/.test(part); // single letters like the "x" in "4 x 2 μm" stay upright
        
        if (isScientific) {
          return <i key={i} className="italic font-medium">{part}</i>;
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
};
