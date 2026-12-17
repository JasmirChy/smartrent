// Complete AD to Bikram Sambat (BS) Date, Month Cycle & Billing Formatter
// Automatically formats in English (Baishakh, Jestha...) or Nepali Devanagari (बैशाख, जेठ...)

export const BS_MONTH_NAMES = [
  'Baishakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

export const BS_MONTH_NAMES_NE = [
  'बैशाख',
  'जेठ',
  'असार',
  'श्रावण',
  'भाद्र',
  'आश्विन',
  'कार्तिक',
  'मंसिर',
  'पुष',
  'माघ',
  'फाल्गुन',
  'चैत्र',
];

const AD_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const AD_MONTH_NAMES_NE = [
  'जनवरी',
  'फेब्रुअरी',
  'मार्च',
  'अप्रिल',
  'मे',
  'जुन',
  'जुलाई',
  'अगस्ट',
  'सेप्टेम्बर',
  'अक्टोबर',
  'नोभेम्बर',
  'डिसेम्बर',
];

const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
const NEPALI_TO_LATIN_DIGIT = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

export function toNepaliDigits(input) {
  if (input === null || input === undefined) return '';
  return String(input).replace(/\d/g, (d) => NEPALI_DIGITS[Number(d)]);
}

function toLatinDigits(input) {
  if (input === null || input === undefined) return '';
  return String(input).replace(/[०-९]/g, (ch) => NEPALI_TO_LATIN_DIGIT[ch] ?? ch);
}

function getActiveLang(overrideLang) {
  if (overrideLang === 'ne' || overrideLang === 'en') {
    return overrideLang;
  }
  try {
    return localStorage.getItem('smartrent_lang') === 'ne' ? 'ne' : 'en';
  } catch {
    return 'en';
  }
}

// Official Nepal Panchanga month lengths for BS years 2078 to 2090
const BS_CALENDAR_DATA = {
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 30, 30, 29, 30, 30],
  2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
};

// Anchor: 2021-04-14 AD = 1 Baishakh 2078 BS
const ANCHOR_AD_UTC = Date.UTC(2021, 3, 14);
const ANCHOR_BS_YEAR = 2078;

const BS_MONTH_ALIAS_TO_INDEX = {
  baishakh: 0,
  baisakh: 0,
  बैशाख: 0,
  वैशाख: 0,
  jestha: 1,
  jeth: 1,
  जेठ: 1,
  ashadh: 2,
  ashar: 2,
  असार: 2,
  आषाढ: 2,
  shrawan: 3,
  shravan: 3,
  srawan: 3,
  श्रावण: 3,
  साउन: 3,
  bhadra: 4,
  bhadau: 4,
  भाद्र: 4,
  भदौ: 4,
  ashwin: 5,
  ashoj: 5,
  आश्विन: 5,
  असोज: 5,
  kartik: 6,
  कार्तिक: 6,
  कात्तिक: 6,
  mangsir: 7,
  mangshir: 7,
  मंसिर: 7,
  मङ्सिर: 7,
  poush: 8,
  paush: 8,
  pus: 8,
  पुष: 8,
  पौष: 8,
  magh: 9,
  माघ: 9,
  falgun: 10,
  phalgun: 10,
  फागुन: 10,
  फाल्गुन: 10,
  chaitra: 11,
  chait: 11,
  चैत्र: 11,
  चैत: 11,
};

// For "MonthA/MonthB" cycles, the first segment is the starting/billing cycle month.
// For standalone AD month labels, map to the starting/billing BS month of that AD period.
const AD_MONTH_TO_CYCLE_BS = {
  january: { bsMonthIndex: 8, yearOffset: 56, pair: 'Poush/Magh', pairNe: 'पुष/माघ' },
  jan: { bsMonthIndex: 8, yearOffset: 56, pair: 'Poush/Magh', pairNe: 'पुष/माघ' },
  february: { bsMonthIndex: 9, yearOffset: 56, pair: 'Magh/Falgun', pairNe: 'माघ/फाल्गुन' },
  feb: { bsMonthIndex: 9, yearOffset: 56, pair: 'Magh/Falgun', pairNe: 'माघ/फाल्गुन' },
  march: { bsMonthIndex: 10, yearOffset: 56, pair: 'Falgun/Chaitra', pairNe: 'फाल्गुन/चैत्र' },
  mar: { bsMonthIndex: 10, yearOffset: 56, pair: 'Falgun/Chaitra', pairNe: 'फाल्गुन/चैत्र' },
  april: { bsMonthIndex: 11, yearOffset: 56, pair: 'Chaitra/Baishakh', pairNe: 'चैत्र/बैशाख' },
  apr: { bsMonthIndex: 11, yearOffset: 56, pair: 'Chaitra/Baishakh', pairNe: 'चैत्र/बैशाख' },
  may: { bsMonthIndex: 0, yearOffset: 57, pair: 'Baishakh/Jestha', pairNe: 'बैशाख/जेठ' },
  june: { bsMonthIndex: 1, yearOffset: 57, pair: 'Jestha/Ashadh', pairNe: 'जेठ/असार' },
  jun: { bsMonthIndex: 1, yearOffset: 57, pair: 'Jestha/Ashadh', pairNe: 'जेठ/असार' },
  july: { bsMonthIndex: 2, yearOffset: 57, pair: 'Ashadh/Shrawan', pairNe: 'असार/श्रावण' },
  jul: { bsMonthIndex: 2, yearOffset: 57, pair: 'Ashadh/Shrawan', pairNe: 'असार/श्रावण' },
  august: { bsMonthIndex: 3, yearOffset: 57, pair: 'Shrawan/Bhadra', pairNe: 'श्रावण/भाद्र' },
  aug: { bsMonthIndex: 3, yearOffset: 57, pair: 'Shrawan/Bhadra', pairNe: 'श्रावण/भाद्र' },
  september: { bsMonthIndex: 4, yearOffset: 57, pair: 'Bhadra/Ashwin', pairNe: 'भाद्र/आश्विन' },
  sep: { bsMonthIndex: 4, yearOffset: 57, pair: 'Bhadra/Ashwin', pairNe: 'भाद्र/आश्विन' },
  october: { bsMonthIndex: 5, yearOffset: 57, pair: 'Ashwin/Kartik', pairNe: 'आश्विन/कार्तिक' },
  oct: { bsMonthIndex: 5, yearOffset: 57, pair: 'Ashwin/Kartik', pairNe: 'आश्विन/कार्तिक' },
  november: { bsMonthIndex: 6, yearOffset: 57, pair: 'Kartik/Mangsir', pairNe: 'कार्तिक/मंसिर' },
  nov: { bsMonthIndex: 6, yearOffset: 57, pair: 'Kartik/Mangsir', pairNe: 'कार्तिक/मंसिर' },
  december: { bsMonthIndex: 7, yearOffset: 57, pair: 'Mangsir/Poush', pairNe: 'मंसिर/पुष' },
  dec: { bsMonthIndex: 7, yearOffset: 57, pair: 'Mangsir/Poush', pairNe: 'मंसिर/पुष' },
};

const pad2 = (n) => String(n).padStart(2, '0');

function findBSMonthIndexInText(text) {
  const lower = String(text || '').toLowerCase();
  // Sort aliases by length descending so multi-character matches run first
  const entries = Object.entries(BS_MONTH_ALIAS_TO_INDEX).sort(
    (a, b) => b[0].length - a[0].length
  );
  for (const [alias, idx] of entries) {
    if (lower.includes(alias.toLowerCase())) {
      return idx;
    }
  }
  return null;
}

function parseADDate(rawInput) {
  if (!rawInput) return null;
  if (rawInput instanceof Date && !Number.isNaN(rawInput.getTime())) {
    const y = rawInput.getFullYear();
    const m = rawInput.getMonth() + 1;
    const d = rawInput.getDate();
    return {
      year: y,
      month: m,
      day: d,
      displayAD: `${y}-${pad2(m)}-${pad2(d)}`,
    };
  }

  const str = toLatinDigits(String(rawInput)).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3]),
      displayAD: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`,
    };
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
      displayAD: `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`,
    };
  }
  return null;
}

export function convertADToBS(rawInput) {
  const ad = parseADDate(rawInput);
  if (!ad) return null;

  const targetUTC = Date.UTC(ad.year, ad.month - 1, ad.day);
  let diffDays = Math.floor((targetUTC - ANCHOR_AD_UTC) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const idx = (ad.month + 8) % 12;
    const approxYear = ad.year + 57;
    const approxMonth = BS_MONTH_NAMES[idx];
    const approxMonthNe = BS_MONTH_NAMES_NE[idx];
    return {
      bsYear: approxYear,
      bsMonthIndex: idx,
      bsMonthName: approxMonth,
      bsMonthNameNe: approxMonthNe,
      bsDay: ad.day,
      formattedBS: `${ad.day} ${approxMonth} ${approxYear} BS`,
      formattedBSNe: `${toNepaliDigits(ad.day)} ${approxMonthNe} ${toNepaliDigits(approxYear)} बि.सं.`,
      displayAD: ad.displayAD,
    };
  }

  let bsYear = ANCHOR_BS_YEAR;
  let bsMonthIndex = 0;
  let bsDay = 1;

  while (diffDays > 0) {
    const monthsArray =
      BS_CALENDAR_DATA[bsYear] || [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30];
    const daysInCurrentMonth = monthsArray[bsMonthIndex];
    const remainingInMonth = daysInCurrentMonth - bsDay;

    if (diffDays <= remainingInMonth) {
      bsDay += diffDays;
      diffDays = 0;
    } else {
      diffDays -= remainingInMonth + 1;
      bsDay = 1;
      bsMonthIndex += 1;
      if (bsMonthIndex >= 12) {
        bsMonthIndex = 0;
        bsYear += 1;
      }
    }
  }

  const bsMonthName = BS_MONTH_NAMES[bsMonthIndex] || 'Baishakh';
  const bsMonthNameNe = BS_MONTH_NAMES_NE[bsMonthIndex] || 'बैशाख';

  return {
    bsYear,
    bsMonthIndex,
    bsMonthName,
    bsMonthNameNe,
    bsDay,
    formattedBS: `${bsDay} ${bsMonthName} ${bsYear} BS`,
    formattedBSNe: `${toNepaliDigits(bsDay)} ${bsMonthNameNe} ${toNepaliDigits(bsYear)} बि.सं.`,
    displayAD: ad.displayAD,
  };
}

export function getBSMonthKeyFromDate(rawInput) {
  const converted = convertADToBS(rawInput);
  if (converted) {
    return `BS-${converted.bsYear}-${pad2(converted.bsMonthIndex + 1)}`;
  }

  const ad = parseADDate(rawInput);
  if (ad) {
    return `AD-${ad.year}-${pad2(ad.month)}`;
  }
  return null;
}

// Normalizes cycle labels ("Kartik/Mangsir 2083 BS", "Mangsir/Poush", "December 2026")
// or fallback dates into one canonical BS billing-month key ("BS-2083-08").
// For "A/B" cycles, "A" (the start month) determines the billing month.
export function normalizeCycleToBSKey(labelInput, fallbackDate) {
  const cleaned = toLatinDigits(String(labelInput || '')).trim();
  const fallbackConverted = convertADToBS(fallbackDate);

  if (cleaned) {
    const yearMatch = cleaned.match(/\b(207\d|208\d|209\d)\b/);
    const bsYear = yearMatch ? Number(yearMatch[1]) : fallbackConverted?.bsYear || 2083;

    // If a slash cycle like "Kartik/Mangsir" or "Mangsir/Poush" is given, inspect the first segment first
    const firstSegment = cleaned.split('/')[0].trim();
    const firstIdx = findBSMonthIndexInText(firstSegment);
    if (firstIdx !== null) {
      return `BS-${bsYear}-${pad2(firstIdx + 1)}`;
    }

    const anyBSIdx = findBSMonthIndexInText(cleaned);
    if (anyBSIdx !== null) {
      return `BS-${bsYear}-${pad2(anyBSIdx + 1)}`;
    }

    const adMonthMatch = cleaned.match(
      /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\b/i
    );
    if (adMonthMatch) {
      const info = AD_MONTH_TO_CYCLE_BS[adMonthMatch[1].toLowerCase()];
      const adYear = Number(adMonthMatch[2]);
      if (info) {
        return `BS-${adYear + info.yearOffset}-${pad2(info.bsMonthIndex + 1)}`;
      }
    }
  }

  return getBSMonthKeyFromDate(fallbackDate);
}

// Formats a canonical BS key ("BS-2083-08") into a consistent display label
export function formatCanonicalBSKey(bsKey, overrideLang) {
  const isNe = getActiveLang(overrideLang) === 'ne';
  const match = /^BS-(\d{4})-(\d{2})$/.exec(String(bsKey || '').trim());
  if (!match) return isNe ? 'सक्रिय चक्र' : 'Active Cycle';

  const bsYear = Number(match[1]);
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  const monthName = isNe ? BS_MONTH_NAMES_NE[monthIdx] : BS_MONTH_NAMES[monthIdx];
  const yearDisplay = isNe ? toNepaliDigits(bsYear) : bsYear;
  const suffix = isNe ? 'बि.सं.' : 'BS';
  return `${monthName} ${yearDisplay} ${suffix}`;
}

export function formatDualMonthFromDate(rawInput, overrideLang) {
  const isNe = getActiveLang(overrideLang) === 'ne';
  const converted = convertADToBS(rawInput);
  const ad = parseADDate(rawInput);

  if (!converted && !ad) {
    return isNe ? 'सक्रिय चक्र' : 'Active Cycle';
  }

  if (converted) {
    const bsMonthLabel = isNe ? converted.bsMonthNameNe : converted.bsMonthName;
    const bsYearLabel = isNe ? toNepaliDigits(converted.bsYear) : converted.bsYear;
    const bsUnitLabel = isNe ? 'बि.सं.' : 'BS';

    if (ad) {
      const adMonthLabel = isNe
        ? AD_MONTH_NAMES_NE[ad.month - 1]
        : AD_MONTH_NAMES[ad.month - 1];
      const adYearLabel = isNe ? toNepaliDigits(ad.year) : ad.year;
      return `${bsMonthLabel} ${bsYearLabel} ${bsUnitLabel} (${adMonthLabel} ${adYearLabel})`;
    }

    return `${bsMonthLabel} ${bsYearLabel} ${bsUnitLabel}`;
  }

  const fallbackAdMonth = isNe
    ? AD_MONTH_NAMES_NE[ad.month - 1]
    : AD_MONTH_NAMES[ad.month - 1];
  const fallbackAdYear = isNe ? toNepaliDigits(ad.year) : ad.year;
  return `${fallbackAdMonth} ${fallbackAdYear}`;
}

export function formatDualDate(rawInput, fallback = 'N/A') {
  const isNe = getActiveLang() === 'ne';
  if (!rawInput) return isNe && fallback === 'N/A' ? 'उपलब्ध छैन' : fallback;
  const str = String(rawInput).trim();
  if (!str || ['Pending', 'Upcoming', 'N/A', 'Verified', 'None'].includes(str)) {
    if (isNe) {
      const map = {
        Pending: 'प्रतीक्षामा',
        Upcoming: 'आगामी',
        'N/A': 'उपलब्ध छैन',
        Verified: 'प्रमाणित',
        None: 'कुनै छैन',
      };
      return map[str] || str || fallback;
    }
    return str || fallback;
  }
  if (str.includes('BS') || str.includes('बि.सं.')) return str;

  const converted = convertADToBS(str);
  if (!converted) return str;
  return isNe
    ? `${converted.displayAD} (${converted.formattedBSNe})`
    : `${converted.displayAD} (${converted.formattedBS})`;
}

export function formatBSOnly(rawInput) {
  if (!rawInput) return '';
  const isNe = getActiveLang() === 'ne';
  const converted = convertADToBS(rawInput);
  if (!converted) return '';
  return isNe ? converted.formattedBSNe : converted.formattedBS;
}

export function formatDualMonthLabel(labelInput, overrideLang) {
  const isNe = getActiveLang(overrideLang) === 'ne';
  if (!labelInput) return isNe ? 'सक्रिय चक्र' : 'Active Cycle';
  const str = String(labelInput).trim();

  const normalizedKey = normalizeCycleToBSKey(str);
  if (normalizedKey && normalizedKey.startsWith('BS-')) {
    return formatCanonicalBSKey(normalizedKey, overrideLang);
  }

  const match = str.match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\b/i
  );
  if (!match) return str;

  const monthKey = match[1].toLowerCase();
  const adYear = Number(match[2]);
  const info = AD_MONTH_TO_CYCLE_BS[monthKey];
  if (!info) return str;

  const bsYear = adYear + info.yearOffset;
  if (isNe) {
    return `${str} (${info.pairNe} ${toNepaliDigits(bsYear)} बि.सं.)`;
  }
  return `${str} (${info.pair} ${bsYear} BS)`;
}

export function generateCycleOptions() {
  const options = [];
  const bsYears = [2082, 2083, 2084];
  for (const yr of bsYears) {
    BS_MONTH_NAMES.forEach((mName, idx) => {
      options.push({
        value: `${mName} ${yr} BS`,
        label: `${mName} ${yr} BS (${BS_MONTH_NAMES_NE[idx]} ${toNepaliDigits(yr)} बि.सं.)`,
      });
    });
  }
  const adMonths = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  for (const yr of [2026, 2027]) {
    for (const m of adMonths) {
      options.push({
        value: `${m} ${yr}`,
        label: formatDualMonthLabel(`${m} ${yr}`),
      });
    }
  }
  return options;
}
