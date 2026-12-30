// e-Devlet hizmet dökümünü satırlara ayırır ve günleri hesaplar. Ekrandan bağımsızdır.
import type { Oge } from '../../belge/oge';

interface Kelime extends Oge {
  id: number;
  off: number;
  ch?: number;
}
interface Parca extends Kelime {
  end: number;
}
export interface Satir {
  y: number;
  h: number;
  page: number;
  words: Kelime[];
  chunks: Parca[];
  text: string;
}
interface Sutun {
  x: number;
  w: number;
  parts: [number, string][];
  label: string;
  type: string | null;
}
interface Baslik {
  cols: Sutun[];
  end: number;
  score: number;
  multiGun: string[] | null;
}
type Yer = [sayfa: number, y: number, h: number];
interface Adli {
  ad: string;
  yer: Yer;
  parca: [number, string][];
}
/** Belgedeki bir hizmet satırı. Tarihler YYYY-AA-GG. */
export interface Kayit extends Adli {
  yil: number | null;
  ay: number | null;
  giris: string | null;
  cikis: string | null;
  gun: number;
  kod: string | null;
  no: string;
  unite?: string;
  iptal: boolean;
  isaret: string | null;
  statu: string;
  sayfa: number;
  ham: string;
  elle?: boolean;
}
type Donemli = Pick<Kayit, 'gun'> & Partial<Pick<Kayit, 'yil' | 'ay' | 'giris' | 'cikis'>>;
export interface Supheli {
  sayfa: number;
  ham: string;
}
export interface Dokum {
  rows: Kayit[];
  uyari: string[];
  supheli: Supheli[];
  adlar: Record<string, string>;
  belgeTarihi: string | null;
  ad: string | null;
  dogum: string | null;
  basliklar: string[];
  lines: Satir[];
  belgeToplam: number[];
  yilToplam: Record<string, number> | null;
}
export interface Kontrol {
  toplam: number;
  toplamTuttu: boolean | null;
  farkYazi: string | null;
}
export interface HesapSecenek {
  dogum?: string;
  itibaren?: string;
  yasSiniri?: number;
}
export const fold = (s: string) =>
  s
    .replace(/[ıİ]/g, 'I')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
const DATE = /^(\d{2})[.\/-](\d{2})[.\/-](\d{4})$/,
  CODE = /^\d{4}[.,]\d{1,2}$/;
const PER = /^((?:19|20)\d\d)[\/.\-](0?[1-9]|1[0-2])$/,
  PER2 = /^(0?[1-9]|1[0-2])[\/.\-]((?:19|20)\d\d)$/;
const AYLAR = [
  'OCAK',
  'SUBAT',
  'MART',
  'NISAN',
  'MAYIS',
  'HAZIRAN',
  'TEMMUZ',
  'AGUSTOS',
  'EYLUL',
  'EKIM',
  'KASIM',
  'ARALIK',
];
export const parseDate = (s: string | null | undefined): string | null => {
  const m = DATE.exec(s || '');
  if (!m) return null;
  const [d, a, y] = [+m[1], +m[2], +m[3]];
  if (a < 1 || a > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  return `${y}-${m[2]}-${m[1]}`;
};
const parsePer = (s: string): [number, number] | null => {
  let m = PER.exec(s);
  if (m) return [+m[1], +m[2]];
  m = PER2.exec(s);
  return m ? [+m[2], +m[1]] : null;
};
const parseAy = (s: string) => {
  if (/^(0?[1-9]|1[0-2])$/.test(s)) return +s;
  const i = AYLAR.indexOf(fold(s));
  return i < 0 ? null : i + 1;
};

function colType(h: string): string | null {
  if (/EKS|NEDEN|NDN/.test(h)) return 'diger';
  if (/ADRES|IS KOLU/.test(h)) return 'diger';
  if (/MESLEK/.test(h)) return /AD[I]?$/.test(h) ? 'meslekAd' : 'meslek';
  if (/UNVAN|IS ?YERI(NIN)? ADI/.test(h)) return 'ad';
  if (/GIRIS|BASLA/.test(h)) return 'giris';
  if (/CIKIS|AYRIL|BITIS/.test(h)) return 'cikis';
  if (/KAZANC|P\.? ?E\.? ?K\b|TUTAR|UCRET/.test(h)) return 'pek';
  if (/IS ?YERI|SICIL|SANDIK/.test(h)) return 'isyeri';
  if (/\bGUN/.test(h)) return 'gun';
  if (/YIL/.test(h) && /\bAY\b|DONEM/.test(h)) return 'donem';
  if (/\bYIL/.test(h)) return 'yil';
  if (/DONEM/.test(h)) return 'donem';
  if (/^AY$|^AYI$/.test(h)) return 'ay';
  if (/MAHIYET/.test(h)) return 'mahiyet';
  if (/BLG|BELGE/.test(h)) return 'belge';
  if (/STATU|KANUN|KURUM|SIGORTALILIK/.test(h)) return 'statu';
  if (/UNITE|SGM/.test(h)) return 'unite';
  return null;
}
// pages: [[{s,x,w,y,h}]]  (y yukarıdan aşağı)
export function toLines(pages: Oge[][]): Satir[] {
  const out: Satir[] = [];
  pages.forEach((items, p) => {
    const words: Kelime[] = [];
    items.forEach((it, id) => {
      if (!it.s.trim()) return;
      const cw = it.w / it.s.length;
      const re = /\S+/g;
      let m;
      while ((m = re.exec(it.s)))
        words.push({ s: m[0], x: it.x + m.index * cw, w: m[0].length * cw, y: it.y, h: it.h || 8, id, off: m.index });
    });
    words.sort((a, b) => a.y - b.y || a.x - b.x);
    const lines: Satir[] = [];
    for (const w of words) {
      const l = lines.at(-1);
      if (l && Math.abs(l.y - w.y) < w.h * 0.4) l.words.push(w);
      else lines.push({ y: w.y, h: w.h, page: p, words: [w], chunks: [], text: '' });
    }
    for (const l of lines) {
      l.words.sort((a, b) => a.x - b.x);
      // aynı kelimenin parçalara bölünmüş halini birleştir
      const ws: Kelime[] = [];
      for (const w of l.words) {
        const q = ws.at(-1);
        if (q && w.x - (q.x + q.w) < w.h * 0.08) {
          q.s += w.s;
          q.w = w.x + w.w - q.x;
        } else ws.push({ ...w });
      }
      l.words = ws;
      for (const w of ws) {
        const q = l.chunks.at(-1);
        if (q && (w.x - (q.x + q.w) < w.h * 0.55 || (q.id === w.id && w.off === q.end + 1))) {
          q.s += ' ' + w.s;
          q.w = w.x + w.w - q.x;
          q.id = w.id;
          q.end = w.off + w.s.length;
        } else l.chunks.push({ ...w, end: w.off + w.s.length });
        w.ch = l.chunks.length;
      }
      l.text = ws.map((w) => w.s).join(' ');
      out.push(l);
    }
  });
  return out;
}
const overlap = (a: { x: number; w: number }, b: { x: number; w: number }) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
function headerAt(lines: Satir[], i: number): Baslik | null {
  const L = lines[i];
  if (L.words.filter((w) => /\d{3}/.test(w.s)).length) return null;
  // başlık birden çok satıra bölünmüş olabilir: 3 satırlık pencereyi birlikte değerlendir
  if (L.chunks.length < 2) return null;
  let a = i,
    b = i;
  const near = (p: number, q: number) =>
    lines[p] &&
    lines[q] &&
    lines[p].page === lines[q].page &&
    Math.abs(lines[p].y - lines[q].y) < Math.max(lines[p].h, lines[q].h) * 1.5 &&
    Math.abs(lines[p].h - lines[q].h) <= L.h * 0.15;
  const texty = (l: Satir) => !l.words.some((w) => /\d{3}/.test(w.s) || /^\d+$/.test(w.s));
  while (b - i < 3 && near(b, b + 1) && texty(lines[b + 1])) b++;
  while (i - a < 2 && near(a - 1, a) && texty(lines[a - 1])) a--;
  const sutun = (c: Parca, y: number): Sutun => ({ x: c.x, w: c.w, parts: [[y, c.s]], label: '', type: null });
  const cols = L.chunks.map((c) => sutun(c, L.y));
  for (let k = a; k <= b; k++) {
    if (k === i) continue;
    for (const c of lines[k].chunks) {
      const o = cols.filter((q) => overlap(q, c) > 0);
      if (o.length === 1) {
        const q = o[0],
          r = Math.max(q.x + q.w, c.x + c.w);
        q.x = Math.min(q.x, c.x);
        q.w = r - q.x;
        q.parts.push([lines[k].y, c.s]);
      } else if (!o.length && lines[k].chunks.length > 1) cols.push(sutun(c, lines[k].y));
    }
  }
  cols.sort((p, q) => p.x - q.x);
  for (const c of cols) {
    c.label = c.parts
      .sort((p, q) => p[0] - q[0])
      .map((p) => p[1])
      .join(' ');
    c.type = colType(fold(c.label));
  }
  const types = new Set(cols.map((c) => c.type).filter((t) => t && t !== 'diger'));
  if (types.size < 2 || (types.size < 3 && !types.has('ad'))) return null;
  // birden çok gün sütunu varsa uzun vade / prim gününü seç
  const g = cols.filter((c) => c.type === 'gun');
  if (g.length > 1) {
    const best = g.find((c) => /UZUN|PRIM/.test(fold(c.label))) || g[0];
    g.forEach((c) => {
      if (c !== best) c.type = 'diger';
    });
  }
  return { cols, end: b, score: types.size, multiGun: g.length > 1 ? g.map((c) => c.label) : null };
}
// e-Devlet "SGK Tescil ve Hizmet Dökümü" satırı: kol, statü, sicil, ad, meslek kodu, işyeri, ünite, dönem, belge türü, kd, giriş, gün, PEK, çıkış, eksik gün, çıkış nedeni
const T = '\\d{2}\\.\\d{2}\\.\\d{4}';
const SATIR = new RegExp(
  `^(\\(.\\))?\\s*4a\\s.*?(?:\\s(\\d{4}\\.\\d{2}))?\\s(\\d{1,7})\\s+(\\d{4})\\s+(\\d{4})/(\\d{1,2})(?:\\s+(\\p{L}+))?(?:\\s+(\\d{1,2}))?(?:\\s+(${T}))?\\s+(-?\\d{1,3})\\s+(-?[\\d,]+\\.\\d{2})(?:\\s+(${T}))?(?:\\s+\\d{1,2}){0,2}$`,
  'u',
);
function edevlet(lines: Satir[]) {
  if (!lines.some((l) => SATIR.test(l.text))) return null;
  const rows: Kayit[] = [],
    supheli: Supheli[] = [],
    yil: Record<string, number> = {},
    adlar: Record<string, string> = {};
  let toplam4a: number | null = null,
    not4b: number | null = null,
    ad = '',
    soyad = '',
    tarih: string | null = null,
    leg: string | null = null;
  for (const L of lines) {
    const t = L.text.trim(),
      F = fold(t);
    let m: RegExpExecArray | null;
    if ((m = SATIR.exec(t))) {
      const iptal = !!m[7] && fold(m[7]).startsWith('IPTAL'),
        g = +m[10];
      rows.push({
        yil: +m[5],
        ay: +m[6],
        giris: parseDate(m[9]),
        cikis: parseDate(m[12]),
        gun: iptal ? -Math.abs(g) : g,
        kod: m[2] || null,
        no: m[3],
        unite: m[4],
        ad: '',
        iptal,
        isaret:
          m[1] === '(Ş)' || m[1] === '(ş)' ? 'şüpheli işyeri' : /^\(k\)$/i.test(m[1] || '') ? 'kontrollü işyeri' : null,
        statu: '4a',
        yer: [L.page, L.y, L.h],
        parca: [],
        sayfa: L.page + 1,
        ham: t.replace(/^(\S+\s+\S+)\s+\d{8,}.*?(?=\s\d{4}\.\d{2}\s|\s\d{1,7}\s+\d{4}\s+\d{4}\/)/, '$1'),
      });
      continue;
    }
    if (/^(\(.\))?\s*4a\s/i.test(t)) {
      supheli.push({ sayfa: L.page + 1, ham: t });
      continue;
    }
    if ((m = /^TOPLAM\s+(\d{4})\s+(-?\d{1,3})\b/.exec(F))) {
      yil[m[1]] = +m[2];
      continue;
    }
    if (/^TOPLAM 4[ABC]/.test(F)) {
      m = /4A[^:]*:\s*([\d.]+)/.exec(F);
      if (m) toplam4a = +m[1].replace(/\./g, '');
      m = /4B[^:]*:\s*([\d.]+)/.exec(F);
      if (m) not4b = +m[1].replace(/\./g, '');
    }
    if (!ad && (m = /^ADI\s*:\s*/.exec(F))) ad = t.slice(m[0].length);
    if (!soyad && (m = /^SOYADI\s*:\s*/.exec(F))) soyad = t.slice(m[0].length);
    if (!tarih && /SORGULAMA ZAMANI/.test(F)) tarih = L.words.map((w) => parseDate(w.s)).find(Boolean) || null;
    if (/MESLEK KODLARI\s*:/.test(F)) {
      leg = t.slice(t.indexOf(':') + 1);
      continue;
    }
    if (leg !== null) {
      if (/KODLARI\s*:/.test(F) || /^\d+-/.test(t) || (/;\s*$/.test(leg) && !/^\d{4}\.?\d{2}:|;/.test(t))) {
        for (const q of leg.matchAll(/(\d{4}\.\d{2}|\d{6})\s*:\s*([^;]+)/g))
          adlar[q[1]] = q[2].replace(/^-\s*/, '').trim();
        leg = null;
      } else leg += ' ' + t;
    }
  }
  if (leg) for (const q of leg.matchAll(/(\d{4}\.\d{2}|\d{6})\s*:\s*([^;]+)/g)) adlar[q[1]] = q[2].trim();
  return { rows, supheli, yil, adlar, toplam4a, not4b, ad: [ad, soyad].filter(Boolean).join(' ') || null, tarih };
}
export function parse(pages: Oge[][]): Dokum {
  const lines = toLines(pages),
    rows: Kayit[] = [],
    uyari: string[] = [],
    supheli: Supheli[] = [],
    unvan = new Map<string, string>(),
    toplamlar: number[] = [],
    unvanlar: (Adli & { k: string })[] = [],
    yetim: [Satir, string, Adli[], number][] = [];
  const E = edevlet(lines);
  const res: Dokum = {
    rows,
    uyari,
    supheli,
    adlar: E?.adlar || {},
    belgeTarihi: E?.tarih || null,
    ad: null,
    dogum: null,
    basliklar: [],
    lines,
    belgeToplam: [],
    yilToplam: null,
  };
  if (!lines.length) {
    uyari.push(
      'Bu PDF’te okunabilir metin yok; taranmış veya fotoğraf çekilmiş bir belge olabilir. e-Devlet’ten indirilen asıl PDF’i kullanın.',
    );
    return res;
  }
  let H: Baslik | null = null,
    lastRow: Kayit | null = null;
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i],
      F = fold(L.text);
    if (!res.dogum && /DOGUM TARIHI/.test(F)) {
      for (const l of [L, lines[i + 1]])
        if (l && !res.dogum) {
          const w = l.words.map((w) => parseDate(w.s)).find(Boolean);
          if (w) res.dogum = w;
        }
    }
    if (!res.ad) {
      const m = /^(?:.*?\s)?AD[I]?\s*(?:VE\s*)?SOYAD[I]?\s*:?\s*(.*)$/.exec(F);
      if (m && !H) {
        const n = m[1].split(' ').filter(Boolean).length;
        if (n) {
          const t: string[] = [];
          for (const w of L.words.slice(-n)) {
            if (/\d|:/.test(w.s)) break;
            t.push(w.s);
          }
          if (t.length > 1) res.ad = t.slice(0, 5).join(' ');
        }
      }
    }
    let h: Baslik | null = null,
      best = i;
    for (let k = i; k < Math.min(i + 3, lines.length); k++) {
      if (k > i && (lines[k].page !== L.page || lines[k - 1].words.some((w) => /\d{3}/.test(w.s)))) break;
      const q = headerAt(lines, k);
      if (q && (!h || q.score > h.score)) {
        h = q;
        best = k;
      }
    }
    if (h && best === i) {
      H = h;
      lastRow = null;
      const lb = h.cols.map((c) => c.label).join(' | ');
      if (!res.basliklar.includes(lb)) res.basliklar.push(lb);
      if (h.multiGun) {
        const m =
          'Belgede birden fazla gün sütunu var (' +
          h.multiGun.join(', ') +
          '). “' +
          h.cols.find((c) => c.type === 'gun')!.label +
          '” kullanıldı.';
        if (!uyari.includes(m)) uyari.push(m);
      }
      i = h.end;
      continue;
    }
    if (h) {
      continue;
    }
    if (/TOPLAM/.test(F)) {
      const inCol = H && H.cols.find((c) => c.type === 'gun');
      const ints = L.words.filter((w) => /^\d{1,3}(\.\d{3})*$|^\d{1,5}$/.test(w.s));
      const w = (inCol && ints.find((w) => overlap(w, inCol) > 0)) || (/GUN/.test(F) && ints.at(-1));
      if (w) toplamlar.push(+w.s.replace(/\./g, ''));
      lastRow = null;
      continue;
    }
    if (!H) continue;
    const cell: Record<string, string[]> = {};
    let pw: Kelime | null = null,
      pc: Sutun | null = null;
    for (const w of L.words) {
      let c = H.cols[0],
        bo = -1e9;
      for (const q of H.cols) {
        const o = overlap(q, w);
        if (o > bo) {
          bo = o;
          c = q;
        }
      }
      if (pw && pw.ch === w.ch && pc?.type === 'ad' && !DATE.test(w.s) && !CODE.test(w.s)) c = pc; // unvanın devamı
      pw = w;
      pc = c;
      const t = c.type || 'diger';
      (cell[t] ??= []).push(w.s);
    }
    const J = (t: string) => (cell[t] || []).join(' ');
    const types = new Set(H.cols.map((c) => c.type));
    if (!types.has('gun')) {
      if (types.has('ad')) {
        // işyeri unvan listesi
        const k = J('isyeri').replace(/\D/g, '') + (E ? '-' + J('unite') : '');
        if (E ? /^\d+-\d+$/.test(k) : k.length >= 5)
          unvanlar.push({ k, ad: '', yer: [L.page, L.y, L.h], parca: [[L.y, J('ad')]] });
        else if (J('ad') && !J('isyeri')) yetim.push([L, J('ad'), unvanlar, L.h]);
      }
      continue;
    }
    const dates = L.words.map((w) => parseDate(w.s)).filter(Boolean);
    let giris = (cell.giris || []).map(parseDate).find(Boolean) || null,
      cikis = (cell.cikis || []).map(parseDate).find(Boolean) || null;
    if (!types.has('giris') && !types.has('cikis')) {
      giris = dates[0] || null;
      cikis = dates[1] || null;
    }
    let per: [number, number] | null = null;
    for (const w of L.words) {
      per = parsePer(w.s);
      if (per) break;
    }
    if (!per) {
      let ys = (cell.yil || cell.donem || []).find((s) => /^(19|20)\d\d$/.test(s));
      const ay = [...(cell.ay || []), ...(cell.donem || []).filter((s) => s !== ys)].map(parseAy).find(Boolean);
      if (!ys && ay && types.has('yil') && !J('yil') && lastRow?.yil) ys = String(lastRow.yil);
      if (ys && ay) per = [+ys, ay];
    }
    const gs = (cell.gun || []).filter((s) => /^-?\d{1,4}$/.test(s)),
      gun = gs.length === 1 ? +gs[0] : null;
    let kod =
      (cell.meslek || []).find((s) => CODE.test(s) || /^\d{6}$/.test(s)) ||
      L.words
        .map((w) => w.s)
        .find((s) => CODE.test(s) && !(types.has('pek') && J('pek').includes(s)) && !parsePer(s)) ||
      null;
    if (kod) {
      kod = kod.replace(',', '.');
      if (!kod.includes('.')) kod = kod.slice(0, 4) + '.' + kod.slice(4);
      kod = kod.replace(/\.(\d)$/, '.0$1');
    }
    if (gun !== null && (per || giris)) {
      let no = J('isyeri').trim(),
        ad = J('ad').trim();
      if (!no && !ad && lastRow && (types.has('isyeri') || types.has('ad'))) {
        no = lastRow.no;
        ad = lastRow.ad;
      }
      const iptal =
        /^I$|IPTAL/.test(fold(J('mahiyet'))) || /\bIPTAL\b/.test(F) || (cell.belge || []).some((s) => fold(s) === 'I');
      lastRow = {
        yil: per?.[0] ?? null,
        ay: per?.[1] ?? null,
        giris,
        cikis,
        gun: iptal ? -Math.abs(gun) : gun,
        kod,
        no,
        ad,
        iptal,
        yer: [L.page, L.y, L.h],
        parca: [[L.y, ad]],
        isaret: /\([ŞşSs]\)\s*4/.test(L.text)
          ? 'şüpheli işyeri'
          : /\([Kk]\)\s*4/.test(L.text)
            ? 'kontrollü işyeri'
            : null,
        statu: J('statu'),
        sayfa: L.page + 1,
        ham: L.text,
      };
      rows.push(lastRow);
    } else if (per || kod || (dates.length && gs.length)) {
      supheli.push({ sayfa: L.page + 1, ham: L.text });
    } else if (types.has('ad') && J('ad') && !cell.gun && !cell.isyeri) yetim.push([L, J('ad'), rows, L.h]);
  }
  // hücre içinde alt satıra taşan unvan parçalarını en yakın satıra bağla
  for (const [L, t, hedef] of yetim) {
    let b: Adli | null = null,
      bd = L.h * 3;
    for (const q of hedef)
      if (q.yer[0] === L.page) {
        const d = Math.abs(q.yer[1] - L.y);
        if (d < bd) {
          bd = d;
          b = q;
        }
      }
    if (b) b.parca.push([L.y, t]);
  }
  for (const q of [...rows, ...unvanlar])
    if (q.parca.length > 1 || !q.ad)
      q.ad = q.parca
        .sort((a, b) => a[0] - b[0])
        .map((p) => p[1])
        .filter(Boolean)
        .join(' ')
        .trim();
  for (const u of unvanlar) unvan.set(u.k, u.ad);
  if (E) {
    // tanınan e-Devlet düzeni: genel okuyucunun satırları yerine bunlar kullanılır
    rows.splice(0, rows.length, ...E.rows);
    supheli.splice(0, supheli.length, ...E.supheli);
    res.ad = E.ad || res.ad;
  }
  // unvanları eşle
  for (const r of rows) {
    if (E) {
      r.ad = unvan.get(r.no + '-' + r.unite) || '';
      continue;
    }
    if (r.ad) continue;
    const k = r.no.replace(/\D/g, '');
    if (k.length < 5) continue;
    if (unvan.has(k)) {
      r.ad = unvan.get(k)!;
      continue;
    }
    const m = [...unvan].filter(([u]) => k.length >= 7 && (u.includes(k) || (u.length >= 7 && k.includes(u))));
    if (m.length === 1) r.ad = m[0][1];
  }
  if (!rows.length)
    uyari.push(
      'Hizmet satırları tanınamadı. Belgenin düzeni farklı. Aşağıdaki “Belge yanlış mı okundu?” bölümünden düzeni kopyalayıp iletin.',
    );
  res.belgeToplam = toplamlar;
  if (E) {
    res.yilToplam = E.yil;
    res.belgeToplam = E.toplam4a === null ? [] : [E.toplam4a];
  }
  if (E?.not4b)
    uyari.push(`Belgede ayrıca ${E.not4b} gün 4b (Bağ-Kur ya da isteğe bağlı) var. Bu günler hesaba katılmadı.`);
  if (E && rows.length && !unvan.size)
    uyari.push('Bu belgede işyeri unvan listesi yok, iş yerleri yalnızca numarayla görünüyor.');
  if (supheli.length) uyari.push(`${supheli.length} satır tam okunamadı ve hesaba katılmadı. Aşağıda listelendi.`);
  const isr = new Set(rows.map((r) => r.isaret).filter(Boolean));
  if (isr.size)
    uyari.push(
      `Belgede ${[...isr].join(' ve ')} işaretli kayıt var. Günleri sayıldı, geçerli olup olmadığını kontrol edin.`,
    );
  const seen = new Set();
  let dup = 0;
  for (const r of rows) {
    const k = r.ham;
    if (seen.has(k)) dup++;
    seen.add(k);
  }
  if (dup) uyari.push(`${dup} satır başka bir satırla birebir aynı. Mükerrer kayıt olabilir, kontrol edin.`);
  const tuhaf = rows.filter((r) => r.gun > 31 && r.yil && !r.giris).length;
  if (tuhaf)
    uyari.push(
      `${tuhaf} satırda bir dönem için 31’den fazla gün var (eski dört aylık dönem kayıtları olabilir). Günler dönemin aylarına dağıtıldı.`,
    );
  return res;
}
/** Belge, SGK'nın hizmet dökümü mü? */
export function hizmetDokumuMu(pages: Oge[][]) {
  const lines = toLines(pages);
  return lines.some((l) => /HIZMET (KAYDI TESPITI|DOKUMU)/.test(fold(l.text)) || SATIR.test(l.text));
}

/** Okunan günleri belgenin kendi toplamlarıyla karşılaştırır. */
export function kontrolEt({
  rows,
  belgeToplam,
  yilToplam,
}: Pick<Dokum, 'rows' | 'belgeToplam' | 'yilToplam'>): Kontrol {
  const toplam = rows.reduce((a, r) => a + r.gun, 0),
    fark: string[] = [];
  let toplamTuttu = belgeToplam.length ? belgeToplam.includes(toplam) : null;
  for (const [y, yazan] of Object.entries(yilToplam || {})) {
    const o = rows.filter((r) => r.yil === +y).reduce((a, r) => a + r.gun, 0);
    if (o !== yazan) fark.push(`${y}: okunan ${o}, belgede ${yazan}`);
  }
  if (yilToplam && !belgeToplam.length && Object.keys(yilToplam).length)
    toplamTuttu = !fark.length && rows.every((r) => r.yil !== null && r.yil in yilToplam);
  if (fark.length) toplamTuttu = false;
  const farkYazi =
    toplamTuttu === false
      ? `Okunan toplam ${toplam} gün${belgeToplam.length ? `, belgede yazan ${[...new Set(belgeToplam)].join(' / ')} gün` : ''}${fark.length ? ` (${fark.join('; ')})` : ''}. Fark var: sonucu kullanmadan satırları kontrol edin.`
      : null;
  return { toplam, toplamTuttu, farkYazi };
}
const ymS = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;
// satırı aylara dağıt: {'2019-03':30}
export function aylaraDagit(r: Donemli): Record<string, number> {
  const s = Math.sign(r.gun) || 1;
  let g = Math.abs(r.gun);
  if (r.yil && g <= 31) return { [ymS(r.yil, r.ay!)]: r.gun };
  const list: [string, number][] = [];
  if (r.yil) {
    // dört aylık dönem
    if (r.ay! <= 3) for (let k = 1; k <= 4; k++) list.push([ymS(r.yil, (r.ay! - 1) * 4 + k), 30]);
    else list.push([ymS(r.yil, r.ay!), 30]);
  } else {
    let [y, m, d] = r.giris!.split('-').map(Number);
    if (r.cikis && r.cikis >= r.giris!) {
      const [Y, M, D] = r.cikis.split('-').map(Number);
      while (y < Y || (y === Y && m <= M)) {
        const son = new Date(y, m, 0).getDate();
        const a = d,
          b = y === Y && m === M ? D : son;
        list.push([ymS(y, m), a === 1 && b === son ? 30 : Math.min(30, b - a + 1)]);
        d = 1;
        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
      }
    } else {
      let k = g;
      while (k > 0) {
        const son = new Date(y, m, 0).getDate(),
          c = Math.min(k, 30, d === 1 ? 30 : son - d + 1);
        list.push([ymS(y, m), c]);
        k -= c;
        d = 1;
        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
      }
    }
  }
  const cap = list.reduce((a, q) => a + q[1], 0),
    o: Record<string, number> = {};
  if (g >= cap) {
    list.forEach(([k, c]) => (o[k] = c * s));
    if (g > cap) o[list.at(-1)![0]] += (g - cap) * s;
    return o;
  }
  let used = 0,
    acc = 0;
  for (const [k, c] of list) {
    acc += c;
    const t = Math.round((acc * g) / cap);
    o[k] = (t - used) * s;
    used = t;
  }
  return o;
}
// secili(r) -> bool ; opt: {dogum, itibaren}
export function hesapla(rows: Kayit[], secili: (r: Kayit) => boolean, opt: HesapSecenek = {}) {
  const ay: Record<string, number> = {},
    not_ = { kucuk: 0, once: 0, mukerrer: 0, sinir: 0 };
  let ham = 0;
  let on8: string | null = null;
  if (opt.dogum) {
    const [y, m, d] = opt.dogum.split('-');
    on8 = `${+y + (opt.yasSiniri ?? 18)}-${m}-${d}`;
  }
  const engel = (k: string, r: Kayit, lim: string | null | undefined) => {
    if (!lim) return false;
    const lm = lim.slice(0, 7);
    if (k < lm) return true;
    if (k > lm || lim.slice(8) === '01') return false;
    if (r.giris && r.giris >= lim && r.giris.slice(0, 7) === k) return false;
    not_.sinir++;
    return true;
  };
  for (const r of rows) {
    if (!secili(r)) continue;
    ham += r.gun;
    for (const [k, g] of Object.entries(aylaraDagit(r))) {
      if (engel(k, r, on8)) {
        not_.kucuk += g;
        continue;
      }
      if (engel(k, r, opt.itibaren)) {
        not_.once += g;
        continue;
      }
      ay[k] = (ay[k] || 0) + g;
    }
  }
  let toplam = 0;
  for (const k in ay) {
    const c = Math.max(0, Math.min(30, ay[k]));
    if (ay[k] > c) not_.mukerrer += ay[k] - c;
    toplam += c;
  }
  return { toplam, ham, ay, ...not_ };
}
export const sureYaz = (g: number) => {
  const y = Math.floor(g / 360),
    a = Math.floor((g % 360) / 30),
    d = g % 30;
  return [y && y + ' yıl', a && a + ' ay', d && d + ' gün'].filter(Boolean).join(' ') || '0 gün';
};
// Kişisel veriyi maskele: rakam->9, harf->X; sadece tablo başlığı kelimeleri kalır
const ACIK = new Set(
  'SOSYAL GUVENLIK KURUMU SGK SIGORTALILIK TESCIL HIZMET KAYDI TESPITI DOKUMU ISYERI UNVAN LISTESI MESLEK KODU KOD ADI SOYADI TC KIMLIK NO NUMARASI DOGUM TARIHI TARIH GUN SAYISI PRIM PRIME ESAS KAZANC PEK YIL AY DONEM GIRIS CIKIS ISE ISTEN EKSIK EKS NEDENI NDN BELGE BLG TURU KANUN STATU STATUSU SICIL UNITE SGM KURUM SANDIK TOPLAM SAYFA MAHIYET BSMK DRC KD EK GSTRG UZUN VADE KISA APHB VE'.split(
    ' ',
  ),
);
export const maskele = (lines: Satir[]) => {
  let p = -1;
  return lines
    .map((l) => {
      const b = l.page !== p ? `--- sayfa ${(p = l.page) + 1} ---\n` : '';
      return (
        b +
        `y${Math.round(l.y)} ` +
        l.chunks
          .map(
            (c) =>
              `[${Math.round(c.x)}-${Math.round(c.x + c.w)}] ` +
              c.s
                .split(' ')
                .map((w) =>
                  w
                    .split(/([^\p{L}\d]+)/u)
                    .map((t) =>
                      ACIK.has(fold(t)) ? t : /^4[abcABC]$/.test(t) ? t : t.replace(/\d/g, '9').replace(/\p{L}/gu, 'X'),
                    )
                    .join(''),
                )
                .join(' '),
          )
          .join(' ')
      );
    })
    .join('\n');
};

// art arda gelen aylardan çalışma dönemleri: [{bas,son}] (tarih varsa YYYY-MM-DD, yoksa YYYY-MM)
export function donemler(rows: Kayit[]) {
  const ay = new Map<string, Kayit[]>();
  for (const r of rows) {
    if (r.gun < 0) continue;
    for (const k in aylaraDagit(r)) {
      if (!ay.has(k)) ay.set(k, []);
      ay.get(k)!.push(r);
    }
  }
  const ks = [...ay.keys()].sort(),
    out: { a: string; b: string }[] = [],
    sira = (k: string) => +k.slice(0, 4) * 12 + +k.slice(5);
  for (const k of ks) {
    const s = out.at(-1);
    if (s && sira(k) - sira(s.b) <= 1) s.b = k;
    else out.push({ a: k, b: k });
  }
  return out.map(({ a, b }) => {
    const g = ay
        .get(a)!
        .map((r) => r.giris)
        .filter((x) => x?.startsWith(a))
        .sort()[0],
      c = ay
        .get(b)!
        .map((r) => r.cikis)
        .filter((x) => x?.startsWith(b))
        .sort()
        .at(-1);
    return { bas: g || a, son: c || b };
  });
}
