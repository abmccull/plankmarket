/**
 * Content filter patterns for PlankMarket anti-circumvention system
 *
 * CONTEXT: PlankMarket is a B2B wholesale flooring marketplace.
 * These patterns must NOT flag legitimate flooring content like dimensions,
 * prices, product IDs, square footage, etc.
 */

export type DetectionLevel = "high" | "medium";

export interface Detection {
  level: DetectionLevel;
  type: string; // e.g., "phone", "email", "url", "social_handle", "intent_phrase"
  match: string;
  index: number;
}

const ZERO_WIDTH_AND_INVISIBLE_CHARS =
  /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g;

/**
 * Normalize Unicode lookalikes (NFKC) and strip zero-width/invisible
 * formatting characters that can be used to obfuscate phone numbers, emails,
 * or domains.
 */
export function normalizeContentText(text: string): string {
  return text.normalize("NFKC").replace(ZERO_WIDTH_AND_INVISIBLE_CHARS, "");
}

function looksLikePhoneSmuggling(match: string): boolean {
  const digits = match.replace(/\D/g, "");
  if (digits.length === 10) return true;
  if (digits.length === 11 && digits.startsWith("1")) return true;
  return false;
}

/**
 * Whitelist patterns - these are legitimate flooring-related content
 * that should NEVER trigger detections
 */
export const WHITELIST_PATTERNS = [
  // Prices: $2.50, $6,250.00, 2.50/sq ft, $2.50/sqft
  /\$\d{1,3}(?:,\d{3})*(?:\.\d{2})?(?:\s*\/\s*(?:sq\.?\s*ft|sqft|square\s*foot))?/gi,

  // Square footage: 2,500 sq ft, 500sqft, 2500 square feet (bounded to <=7 digits)
  /\b\d{1,3}(?:,\d{3}){0,2}\s*(?:sq\.?\s*ft|sqft|square\s*feet?)\b/gi,
  /\b\d{1,7}\s*(?:sq\.?\s*ft|sqft|square\s*feet?)\b/gi,

  // Dimensions with quotes: 48" x 40", 3/4" x 5", 12"x12"
  /\d+(?:\/\d+)?"\s*x\s*\d+(?:\/\d+)?"/gi,

  // Dimensions without quotes: 48x40, 12x12, 3x5
  /\b\d+\s*x\s*\d+(?:\s*x\s*\d+)?\b/gi,

  // Product IDs/SKUs: SKU #555-1234, Model 555-1234, SKU-12345, SKU: 12345
  /\b(?:SKU|Model|Item|Part)\s*[:#]?\s*[\w-]+/gi,

  // Order/reference numbers: PM-XXXXXXXX, ORD-12345, #12345
  /\b(?:PM|ORD|REF|INV)-[\w-]+\b/gi,
  /\b#\d{4,9}\b/g,

  // ZIP codes: 5-digit standalone (not preceded by phone-like patterns)
  /(?<!\d{3}[-.\s])\b\d{5}\b(?![-.\s]\d{4})/g,

  // Thickness measurements: 3/4", 1/2", 0.5"
  /\b\d+\/\d+"\b/g,
  /\b\d+\.\d+"\b/g,
];

/**
 * HIGH-CONFIDENCE patterns - these should BLOCK content
 */

// US phone numbers - all common formats
export const PHONE_PATTERNS = [
  // (555) 123-4567
  /\(\d{3}\)\s*\d{3}[-.\s]?\d{4}/g,

  // 555-123-4567, 555.123.4567, 555 123 4567
  /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g,

  // 5551234567 (10 digits together)
  /\b\d{10}\b/g,

  // +1-555-123-4567, +1 (555) 123-4567
  /\+1[-.\s]?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g,

  // 1-800/888/877/866/855/844/833-555-1234 (toll-free)
  /\b1[-.\s]?\(?8(?:00|88|77|66|55|44|33)\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g,
];

// Email addresses
export const EMAIL_PATTERNS = [
  // Standard email pattern: name@domain.com
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
];

const FLOORING_UNIT_ABBREVIATIONS = new Set([
  "ft",
  "in",
  "mm",
  "sq",
  "sf",
  "lf",
  "oz",
  "lb",
  "mil",
]);

// URLs and domain names
export const URL_PATTERNS = [
  // Explicit URLs with scheme or www. prefix
  /\b(?:https?:\/\/|www\.)[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:\/[^\s]*)?/gi,

  // Bare domains with recognized TLDs (never matches flooring units like sq.ft or titles like Mr.Smith)
  /\b[a-zA-Z0-9-]+\.(?:com|net|org|io|co|biz|info|us|shop|store|app|dev|ai|site|online|xyz|pro|me|tv|gg|cc|ly|ca|uk)(?:\/[^\s]*)?\b/gi,
];

/**
 * MEDIUM-CONFIDENCE patterns - flag for admin review, don't block
 */

// Social handles: @username (but not email @)
export const SOCIAL_HANDLE_PATTERNS = [
  // @username (not preceded by alphanumeric, not followed by domain)
  /(?<![a-zA-Z0-9])@[a-zA-Z0-9_]{3,}(?!\.[a-zA-Z]{2,})/g,
];

// "at/dot" email obfuscation: "name at domain dot com"
export const EMAIL_SUBSTITUTION_PATTERNS = [
  /\b[\w.-]+\s+(?:at|AT|@)\s+[\w.-]+\s+(?:dot|DOT|\.)\s+(?:com|net|org|io|co)\b/gi,
];

// Intent phrases indicating desire to share contact info
export const INTENT_PHRASE_PATTERNS = [
  /\b(?:call|text|email|contact|reach)\s+(?:me|us)\s+(?:at|on|@)/gi,
  /\bmy\s+(?:phone|number|email|cell)\s+(?:is|:)/gi,
  /\breach\s+(?:me|us)\s+at\b/gi,
  /\bget\s+in\s+touch\s+(?:at|via)\b/gi,
  /\bmessage\s+me\s+(?:at|on)\b/gi,
];

function findPhoneSpans(text: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  for (const pattern of PHONE_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      spans.push([match.index, match.index + match[0].length]);
      if (match[0].length === 0) {
        pattern.lastIndex++;
      }
    }
  }
  return spans;
}

/**
 * Helper to strip whitelisted content from text before analysis.
 * Never strips tokens that contain or overlap 10-digit (or 1+10-digit) phone numbers.
 */
export function stripWhitelistedContent(text: string): string {
  let cleaned = normalizeContentText(text);
  const phoneSpans = findPhoneSpans(cleaned);

  for (const pattern of WHITELIST_PATTERNS) {
    cleaned = cleaned.replace(pattern, (matched, ...args: unknown[]) => {
      const offset = args.find((arg): arg is number => typeof arg === "number");
      const matchStart = offset ?? -1;
      const matchEnd = matchStart >= 0 ? matchStart + matched.length : -1;
      const overlapsPhone =
        matchStart >= 0 &&
        phoneSpans.some(([start, end]) => matchStart < end && matchEnd > start);

      if (overlapsPhone || looksLikePhoneSmuggling(matched)) {
        return matched;
      }

      return " ".repeat(matched.length);
    });
  }

  return cleaned;
}

function isFlooringUnitFalsePositive(match: string): boolean {
  if (/^(?:https?:\/\/|www\.)/i.test(match)) {
    return false;
  }
  const host = match.split("/")[0] ?? match;
  const parts = host.toLowerCase().split(".");
  if (parts.length !== 2) return false;
  const [left, right] = parts;
  return (
    FLOORING_UNIT_ABBREVIATIONS.has(right ?? "") ||
    (FLOORING_UNIT_ABBREVIATIONS.has(left ?? "") &&
      FLOORING_UNIT_ABBREVIATIONS.has(right ?? ""))
  );
}

/**
 * Run all high-confidence patterns and return detections
 */
export function detectHighConfidence(text: string): Detection[] {
  const normalized = normalizeContentText(text);
  const detections: Detection[] = [];

  // Phone numbers
  for (const pattern of PHONE_PATTERNS) {
    const matches = normalized.matchAll(pattern);
    for (const match of matches) {
      detections.push({
        level: "high",
        type: "phone",
        match: match[0],
        index: match.index!,
      });
    }
  }

  // Email addresses
  for (const pattern of EMAIL_PATTERNS) {
    const matches = normalized.matchAll(pattern);
    for (const match of matches) {
      detections.push({
        level: "high",
        type: "email",
        match: match[0],
        index: match.index!,
      });
    }
  }

  // URLs
  for (const pattern of URL_PATTERNS) {
    const matches = normalized.matchAll(pattern);
    for (const match of matches) {
      if (isFlooringUnitFalsePositive(match[0])) continue;
      detections.push({
        level: "high",
        type: "url",
        match: match[0],
        index: match.index!,
      });
    }
  }

  return detections;
}

/**
 * Run all medium-confidence patterns and return detections
 */
export function detectMediumConfidence(text: string): Detection[] {
  const normalized = normalizeContentText(text);
  const detections: Detection[] = [];

  // Social handles
  for (const pattern of SOCIAL_HANDLE_PATTERNS) {
    const matches = normalized.matchAll(pattern);
    for (const match of matches) {
      detections.push({
        level: "medium",
        type: "social_handle",
        match: match[0],
        index: match.index!,
      });
    }
  }

  // Email substitution patterns
  for (const pattern of EMAIL_SUBSTITUTION_PATTERNS) {
    const matches = normalized.matchAll(pattern);
    for (const match of matches) {
      detections.push({
        level: "medium",
        type: "email_substitution",
        match: match[0],
        index: match.index!,
      });
    }
  }

  // Intent phrases
  for (const pattern of INTENT_PHRASE_PATTERNS) {
    const matches = normalized.matchAll(pattern);
    for (const match of matches) {
      detections.push({
        level: "medium",
        type: "intent_phrase",
        match: match[0],
        index: match.index!,
      });
    }
  }

  return detections;
}

/**
 * Run all patterns (high and medium confidence) and return all detections
 */
export function detectAllPatterns(text: string): Detection[] {
  const cleaned = stripWhitelistedContent(text);

  const highConfidence = detectHighConfidence(cleaned);
  const mediumConfidence = detectMediumConfidence(cleaned);

  return [...highConfidence, ...mediumConfidence];
}
