const decodeHtmlEntities = (input: string) => {
  // Minimal set used by the Saavn wrapper responses.
  return input
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
};

/**
 * Saavn sometimes returns titles with HTML entities and "from &quot;...&quot;"
 * inside braces (e.g. film-name metadata). This keeps the visible title clean.
 */
export const sanitizeSongTitle = (raw: string): string => {
  if (!raw) {
    return raw;
  }

  let s = decodeHtmlEntities(String(raw));

  // Remove noisy "from " phrases when they wrap quoted text.
  s = s.replace(/\bfrom\s+"([^"]+)"/gi, '$1');
  s = s.replace(/\bfrom\s+'([^']+)'/gi, '$1');

  // Collapse extra whitespace.
  s = s.replace(/\s{2,}/g, ' ').trim();
  return s;
};

