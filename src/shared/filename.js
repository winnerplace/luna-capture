const pad = (value) => String(value).padStart(2, '0');
const INVALID_CHARACTERS = /[\\/:*?"<>|\u0000-\u001f]+/g;

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function slugOf(pathname) {
  return safeDecode(pathname)
    .split('/')
    .filter(Boolean)
    .join('-')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60);
}

function hostOf(url) {
  try {
    const { hostname, pathname } = new URL(url);
    const host = hostname.replace(/^www\./, '').replace(/[^a-z0-9.-]+/gi, '-');
    return { host: host || 'capture', slug: slugOf(pathname) };
  } catch {
    return { host: 'capture', slug: '' };
  }
}

export function timestamp(date) {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${day}_${time}`;
}

export function buildFilename({ url, date = new Date(), ext }) {
  const { host, slug } = hostOf(url);
  return `${[host, slug, timestamp(date)].filter(Boolean).join('_')}.${ext}`;
}

export function sanitizeFilename(name, ext) {
  const cleaned = name.replace(INVALID_CHARACTERS, '-').replace(/^[\s.-]+|[\s.-]+$/g, '');
  const base = cleaned.replace(/\.(png|jpe?g|pdf)$/i, '') || 'luna-capture';
  return `${base}.${ext}`;
}
