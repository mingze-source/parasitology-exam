// Answer checking shared by the results page and the statistics page.

const CJK = '\u4e00-\u9fa5';

// Stage / form words that are not part of the parasite's name.
// English words only match as WHOLE words, so "ova" no longer eats the middle of
// "ovale" / "donovani", nor "cyst" the start of "Cystoisospora".
const EN_STAGE = /\b(?:oocysts?|cysts?|trophozoites?|eggs?|ova|adults?|larvae?|larval|forms?|stages?)\b/gi;
const ZH_STAGE = /(?:未受精卵|受精卵|包囊|胞囊|囊體|滋養體|滋養|營養體|活動體|活動型|卵囊|裂殖體|配子體|配子囊|子孢子|環狀體|幼蟲|成蟲)/g;
// A lone 卵 / 型 is only a stage word at the END of a name ("鞭蟲卵"), never inside one ("卵形瘧原蟲").
const ZH_STAGE_TAIL = new RegExp(`(?<=[${CJK}]{2})[卵型](?![${CJK}])`, 'g');

export function stripStageWords(text: string): string {
  return text.replace(ZH_STAGE, ' ').replace(ZH_STAGE_TAIL, ' ').replace(EN_STAGE, ' ');
}

// Helper to extract parasite names
export function parseParasiteNames(answer: string) {
  const cleanedAnswer = stripStageWords(answer).replace(/[()（）]/g, ' ');

  // Extract Chinese name (any Chinese characters with length >= 2)
  const chineseMatch = cleanedAnswer.match(new RegExp(`[${CJK}]{2,}`, 'g'));
  const chineseName = chineseMatch ? chineseMatch[0] : '';

  // Latin words, plus an abbreviated genus such as the "E" in "E. histolytica"
  const englishWords = cleanedAnswer.match(/[A-Za-z]{3,}|[A-Za-z](?=\.\s*[A-Za-z]{3,})/g) || [];
  const [first = '', second = ''] = englishWords;
  let scientificName = '';
  if (second && !/^(?:spp?|species)$/i.test(second)) {
    // Scientific binomial name has 2 parts (Genus species)
    scientificName = `${first.length === 1 ? `${first}.` : first} ${second}`;
  } else if (first.length > 1) {
    scientificName = first; // genus only ("Taenia spp.")
  }

  return {
    chineseName: chineseName.trim(),
    scientificName: scientificName.trim()
  };
}

const onlyChinese = (str: string) => str.replace(new RegExp(`[^${CJK}]`, 'g'), '');

// Helper to safely clean Chinese names for fair, robust comparison
export function normalizeChinese(str: string): string {
  // Keep only Chinese characters
  let clean = onlyChinese(str);

  // Safe suffix stripping: only strip common suffixes if the remaining name is at least 2 characters
  const suffixes = ['原蟲', '線蟲', '吸蟲', '絛蟲', '鞭蟲', '蟯蟲', '鉤蟲', '蛔蟲', '蟲', '屬'];
  for (const suffix of suffixes) {
    if (clean.endsWith(suffix) && clean.length - suffix.length >= 2) {
      clean = clean.slice(0, -suffix.length);
      break;
    }
  }
  return clean;
}

// Genus matches when written in full, or when either side is abbreviated to its first letter
function genusMatches(user: string, correct: string): boolean {
  if (user === correct) return true;
  if (user.length === 1 || correct.length === 1) return user[0] === correct[0];
  return false;
}

/** "犬蛔蟲" contains "蛔蟲" but is another species: the word in front of the name tells them apart. */
function isRelative(input: string, correct: string): boolean {
  const prefix = input.match(/^(?:犬|狗|貓|弓|豬|牛|羊|馬|鼠|猴|雞|鳥|魚|浣熊)/)?.[0];
  return !!prefix && !correct.startsWith(prefix);
}

const GROUP = /(?:錐蟲|絲蟲|線蟲|吸蟲|絛蟲|鞭蟲|蟯蟲|鉤蟲|蛔蟲)$/;
/** "美洲錐蟲" is not "美洲鉤蟲", although both start with 美洲. */
function differentGroup(input: string, correct: string): boolean {
  const a = input.match(GROUP)?.[0], b = correct.match(GROUP)?.[0];
  return !!a && !!b && a !== b;
}

// Client-side auto-grader for typing
export function checkAnswer(userInput: string, correctAnswer: string): { score: number; scientificMatch: boolean; chineseMatch: boolean } {
  const cleanInput = userInput.trim().toLowerCase();
  if (!cleanInput) {
    return { score: 0, scientificMatch: false, chineseMatch: false };
  }

  const { chineseName, scientificName } = parseParasiteNames(correctAnswer);

  // Clean stage words from user input for clean matching
  const strippedUserInput = stripStageWords(cleanInput).trim();

  let scientificMatch = false;
  let chineseMatch = false;

  // 1. Check scientific name (學名 - worth 2 points)
  if (scientificName) {
    const correctScientificWords = scientificName.toLowerCase().replace(/\./g, '').split(/\s+/).filter(Boolean);
    const userEnglishWords = strippedUserInput.match(/[a-z]+/g) || [];

    if (correctScientificWords.length >= 2) {
      if (userEnglishWords.length >= 2) {
        const [u0 = '', u1 = ''] = userEnglishWords;
        const [c0 = '', c1 = ''] = correctScientificWords;
        if (u1 === c1 && genusMatches(u0, c0)) scientificMatch = true;
      }
    } else if (correctScientificWords.length === 1) {
      if (userEnglishWords.length >= 1 && userEnglishWords[0] === correctScientificWords[0]) {
        scientificMatch = true;
      }
    }
  }

  // 2. Check Chinese name (中文 - worth 1 point)
  if (chineseName) {
    const rawInputCh = onlyChinese(strippedUserInput);
    const rawCorrectCh = onlyChinese(chineseName);
    const cleanInputCh = normalizeChinese(strippedUserInput);
    const cleanCorrectCh = normalizeChinese(chineseName);

    if (cleanInputCh && cleanCorrectCh && !differentGroup(rawInputCh, rawCorrectCh)) {
      if (cleanInputCh === cleanCorrectCh || rawInputCh === rawCorrectCh) {
        chineseMatch = true;
      } else if (rawInputCh.includes(cleanCorrectCh) && rawInputCh.length <= rawCorrectCh.length + 3 && !isRelative(rawInputCh, rawCorrectCh)) {
        // A longer form of the same name ("中華肝吸蟲" for "肝吸蟲"), but not a list of several species
        chineseMatch = true;
      } else if (cleanCorrectCh.includes(cleanInputCh) && cleanInputCh.length >= Math.max(2, cleanCorrectCh.length - 1)) {
        chineseMatch = true;
      }
    }
  }

  // Fallback for direct match of raw alphanumeric strings if no specific matches found
  if (!scientificMatch && !chineseMatch) {
    const normalizeStr = (str: string) => str.toLowerCase().replace(new RegExp(`[^a-z0-9${CJK}]`, 'g'), '');
    const normInput = normalizeStr(strippedUserInput);
    const normCorrectDirect = normalizeStr(stripStageWords(correctAnswer));
    if (normInput === normCorrectDirect && normInput.length > 0) {
      if (/[a-z]{3,}/i.test(normCorrectDirect)) {
        scientificMatch = true;
      } else {
        chineseMatch = true;
      }
    }
  }

  let score = 0;
  if (scientificMatch) {
    score = 2;
  } else if (chineseMatch) {
    score = 1;
  }

  return {
    score,
    scientificMatch,
    chineseMatch
  };
}

// ---- Which species did the student actually write? ----

export interface Species { key: string; label: string; answer: string }

/** One entry per species in the bank (stages such as cyst / egg collapse into one). */
export function speciesKey(answer: string): string {
  const { chineseName, scientificName } = parseParasiteNames(answer);
  return (scientificName || normalizeChinese(chineseName) || answer).toLowerCase();
}

export function buildSpeciesList(answers: string[]): Species[] {
  const map = new Map<string, Species>();
  for (const a of answers) {
    const key = speciesKey(a);
    if (!key || map.has(key)) continue;
    const { chineseName, scientificName } = parseParasiteNames(a);
    map.set(key, { key, answer: a, label: [chineseName, scientificName].filter(Boolean).join(' ') || a });
  }
  return [...map.values()];
}

/** Best match for a written answer, or null when it doesn't name any species in the bank. */
export function identifySpecies(input: string, species: Species[]): Species | null {
  if (!input || !input.trim()) return null;
  let best: Species | null = null;
  let bestScore = 0;
  for (const sp of species) {
    const g = checkAnswer(input, sp.answer);
    if (g.score > bestScore) { best = sp; bestScore = g.score; if (bestScore === 2) break; }
  }
  return best;
}
