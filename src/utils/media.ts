export type MediaImage = {
  quality?: string;
  url?: string;
  link?: string;
};

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
};

export const normalizeMediaUrl = (rawUrl?: string) => {
  if (!rawUrl) {
    return undefined;
  }

  let nextUrl = rawUrl.trim();
  Object.entries(HTML_ENTITY_MAP).forEach(([entity, value]) => {
    nextUrl = nextUrl.replaceAll(entity, value);
  });
  nextUrl = nextUrl.replace(/^"+|"+$/g, '');

  if (nextUrl.startsWith('http://')) {
    nextUrl = `https://${nextUrl.slice('http://'.length)}`;
  }

  return nextUrl || undefined;
};

export const getBestImageUrl = (
  images?: MediaImage[],
  preferredQualities: string[] = ['500x500', '150x150']
) => {
  if (!Array.isArray(images) || !images.length) {
    return undefined;
  }

  for (const quality of preferredQualities) {
    const image = images.find((item) => item.quality === quality);
    const preferredUrl = normalizeMediaUrl(image?.link ?? image?.url);
    if (preferredUrl) {
      return preferredUrl;
    }
  }

  return normalizeMediaUrl(images[0]?.link ?? images[0]?.url);
};

export const getArtistsText = (
  artists?: Array<{ name?: string } | string> | string,
  fallback: string = 'Unknown Artist'
) => {
  if (typeof artists === 'string') {
    const value = artists.trim();
    return value.length ? value : fallback;
  }

  if (Array.isArray(artists)) {
    const names = artists
      .map((artist) => (typeof artist === 'string' ? artist : artist?.name ?? ''))
      .map((name) => name.trim())
      .filter(Boolean)
      .join(', ');
    return names.length ? names : fallback;
  }

  return fallback;
};
