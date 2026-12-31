// PDF sayfasındaki dağınık yazıları paragraflara, çizgileri tablolara çevirir. Resimler alınmaz.
import type { Blok, Bolum, Hucre, Kosu, Paragraf, Tablo } from '../../belge/docx';
import type { Cizgi, Yazi, YaziliSayfa } from '../../belge/pdfYazi';

interface Satir {
  yazilar: Yazi[];
  x: number;
  sag: number;
  y: number;
  boy: number;
}
interface Kutu {
  sol: number;
  sag: number;
  ust: number;
  alt: number;
}
const PAY = 3;

function satirla(yazilar: Yazi[]): Satir[] {
  const satirlar: Satir[] = [];
  for (const t of [...yazilar].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const s = satirlar.at(-1);
    if (s && Math.abs(t.y - s.y) < Math.min(t.boy, s.boy) * 0.4) {
      s.yazilar.push(t);
      if (t.boy > s.boy) [s.boy, s.y] = [t.boy, t.y];
    } else satirlar.push({ yazilar: [t], x: 0, sag: 0, y: t.y, boy: t.boy });
  }
  for (const s of satirlar) {
    s.yazilar.sort((a, b) => a.x - b.x);
    s.x = s.yazilar[0].x;
    s.sag = Math.max(...s.yazilar.map((t) => t.x + t.w));
  }
  return satirlar;
}

/** Aralığın sekmeyle mi boşlukla mı geçileceği. */
const sekmeMi = (once: Yazi, t: Yazi) => {
  const ara = t.x - once.x - once.w;
  return ara > t.boy * 2.2 || (ara > t.boy * 0.35 && t.s.startsWith(':'));
};
const sekmeli = (s: Satir) => s.yazilar.some((t, i) => i > 0 && sekmeMi(s.yazilar[i - 1], t));

function kosular(satirlar: Satir[], genel: { boy: number; yaziTipi: string }): Kosu[] {
  const l: Kosu[] = [];
  for (const [i, s] of satirlar.entries())
    for (const [j, t] of s.yazilar.entries()) {
      const once = s.yazilar[j - 1];
      let ara = i && !j ? ' ' : '';
      if (once) ara = sekmeMi(once, t) ? '\t' : t.x - once.x - once.w > t.boy * 0.12 ? ' ' : '';
      const boy = Math.round(t.boy * 2) / 2;
      const k: Kosu = {
        metin: ara + t.s,
        ...(t.kalin && { kalin: true }),
        ...(t.egik && { egik: true }),
        ...(Math.abs(boy - genel.boy) >= 0.5 && { boy }),
        ...(t.yaziTipi !== genel.yaziTipi && { yaziTipi: t.yaziTipi }),
      };
      const son = l.at(-1);
      if (son && son.kalin === k.kalin && son.egik === k.egik && son.boy === k.boy && son.yaziTipi === k.yaziTipi)
        son.metin += k.metin;
      else l.push(k);
    }
  return l;
}

const MADDE = /^([-–•▪●○*]|\(?\d{1,3}[.)-]|\(?[a-zçğıöşü][.)])(\s|$)/i;
/** Satırları paragraflara toplar. `alt`, üstteki içeriğin bittiği yerdir. */
function paragrafla(
  satirlar: Satir[],
  kutu: Kutu,
  genel: { boy: number; yaziTipi: string },
  hucrede = false,
): { p: Paragraf; ust: number; alt: number }[] {
  const en = kutu.sag - kutu.sol;
  const orta = (kutu.sol + kutu.sag) / 2;
  const hizaBul = (s: Satir): Paragraf['hiza'] => {
    const [sol, sag] = [s.x - kutu.sol, kutu.sag - s.sag];
    if (sekmeli(s)) return 'sol';
    if (Math.abs((s.x + s.sag) / 2 - orta) < Math.max(3, en * 0.015) && sol > en * 0.04 && sol > 6) return 'orta';
    return sag < Math.max(4, en * 0.02) && sol > (hucrede ? sag + 6 : en * 0.3) ? 'sag' : 'sol';
  };
  const gruplar: { satirlar: Satir[]; hiza: Paragraf['hiza'] }[] = [];
  for (const s of satirlar) {
    const g = gruplar.at(-1);
    const once = g?.satirlar.at(-1);
    const hiza = hizaBul(s);
    if (g && once) {
      const aralik = s.y - once.y;
      const ilkSozcuk = s.yazilar[0].s.split(/\s/, 1)[0].length * s.boy * 0.5;
      const surer =
        Math.abs(s.boy - once.boy) < 1 &&
        aralik < s.boy * 2.1 &&
        (g.satirlar.length < 2 || Math.abs(aralik - (once.y - g.satirlar.at(-2)!.y)) < s.boy * 0.25) &&
        g.hiza === 'sol' &&
        hiza !== 'sag' &&
        !sekmeli(once) &&
        !sekmeli(s) &&
        // Sıradaki sözcük üst satıra sığmıyorsa satır kendiliğinden bölünmüştür.
        kutu.sag - once.sag < ilkSozcuk + s.boy * 0.6 &&
        s.x - kutu.sol < en * 0.25 &&
        s.x <= g.satirlar[0].x + s.boy * 2 &&
        (g.satirlar.length < 2 || Math.abs(s.x - once.x) < 3) &&
        !MADDE.test(s.yazilar[0].s);
      if (surer) {
        g.satirlar.push(s);
        continue;
      }
    }
    gruplar.push({ satirlar: [s], hiza });
  }
  return gruplar.map(({ satirlar: l, hiza }) => {
    const [ilk, ikinci] = l;
    const son = l.at(-1)!;
    const p: Paragraf = { tur: 'paragraf', kosular: kosular(l, genel) };
    if (l.length > 1 && l.slice(0, -1).every((s) => kutu.sag - s.sag < 2.5)) p.hiza = 'iki';
    else if (hiza !== 'sol') p.hiza = hiza;
    if (hiza === 'sol') {
      const sol = (ikinci ?? ilk).x - kutu.sol;
      if (sol > 2) p.sol = sol;
      if (ikinci && Math.abs(ilk.x - ikinci.x) > 2) p.ilk = ilk.x - ikinci.x;
      if (sekmeli(ilk))
        p.sekmeler = ilk.yazilar.flatMap((t, i) => (i && sekmeMi(ilk.yazilar[i - 1], t) ? [t.x - kutu.sol] : []));
    }
    const aralik = ikinci ? ikinci.y - ilk.y : 0;
    if (aralik > ilk.boy * 1.25) p.satir = aralik;
    return { p, ust: ilk.y - ilk.boy * 0.95, alt: son.y + son.boy * 0.22 };
  });
}

const birlestir = (sayilar: number[]) => {
  const l: number[] = [];
  for (const n of [...sayilar].sort((a, b) => a - b)) if (!l.length || n - l.at(-1)! > PAY) l.push(n);
  return l;
};

/** Birbirine değen çizgileri tablolara ayırır. */
export function tablolar(cizgiler: Cizgi[]): Cizgi[][] {
  const bag = cizgiler.map((_, i) => i);
  const kok = (i: number): number => (bag[i] === i ? i : (bag[i] = kok(bag[i])));
  // Sayfada binlerce çizgi olan çizimler tablo değildir.
  if (cizgiler.length > 4000) return [];
  for (let i = 0; i < cizgiler.length; i++)
    for (let j = 0; j < i; j++) {
      const [a, b] = [cizgiler[i], cizgiler[j]];
      if (a.x1 <= b.x2 + PAY && b.x1 <= a.x2 + PAY && a.y1 <= b.y2 + PAY && b.y1 <= a.y2 + PAY) bag[kok(i)] = kok(j);
    }
  const gruplar = new Map<number, Cizgi[]>();
  cizgiler.forEach((c, i) => gruplar.set(kok(i), [...(gruplar.get(kok(i)) ?? []), c]));
  return [...gruplar.values()];
}

function tabloYap(cizgiler: Cizgi[], yazilar: Yazi[], genel: { boy: number; yaziTipi: string }) {
  const dikey = cizgiler.filter((c) => c.x2 - c.x1 < 0.8);
  const yatay = cizgiler.filter((c) => c.x2 - c.x1 >= 0.8);
  const xs = birlestir([...dikey.map((c) => c.x1), ...yatay.flatMap((c) => [c.x1, c.x2])]);
  const ys = birlestir([...yatay.map((c) => c.y1), ...dikey.flatMap((c) => [c.y1, c.y2])]);
  const [sutun, satir] = [xs.length - 1, ys.length - 1];
  // Tek kutu çerçevedir: içindeki yazı paragraf olarak kalır.
  if (sutun < 1 || satir < 1 || sutun * satir < 2 || sutun > 60 || !dikey.length || !yatay.length) return null;
  const orta = (l: number[], i: number) => (l[i] + l[i + 1]) / 2;
  const dikeyVar = (x: number, r: number) =>
    dikey.some((c) => Math.abs(c.x1 - xs[x]) <= PAY && c.y1 < orta(ys, r) && c.y2 > orta(ys, r));
  const yatayVar = (y: number, k: number) =>
    yatay.some((c) => Math.abs(c.y1 - ys[y]) <= PAY && c.x1 < orta(xs, k) && c.x2 > orta(xs, k));

  const dolu = Array.from({ length: satir }, () => Array<boolean>(sutun).fill(false));
  const alinan = new Set<Yazi>();
  const satirlar: Tablo['satirlar'] = [];
  for (let r = 0; r < satir; r++) {
    const hucreler: Hucre[] = [];
    for (let k = 0; k < sutun; k++) {
      if (dolu[r][k]) continue;
      let enine = 1;
      while (k + enine < sutun && !dolu[r][k + enine] && !dikeyVar(k + enine, r)) enine++;
      let boyuna = 1;
      const araAcik = (q: number) => {
        for (let i = k; i < k + enine; i++) if (yatayVar(q, i) || (i > k && dikeyVar(i, q))) return false;
        return true;
      };
      while (r + boyuna < satir && araAcik(r + boyuna)) boyuna++;
      for (let i = r; i < r + boyuna; i++) dolu[i].fill(true, k, k + enine);
      const kutu = { sol: xs[k], sag: xs[k + enine], ust: ys[r], alt: ys[r + boyuna] };
      const icinde = yazilar.filter((t) => {
        const [x, y] = [t.x + t.w / 2, t.y - t.boy * 0.3];
        return x > kutu.sol && x < kutu.sag && y > kutu.ust && y < kutu.alt;
      });
      icinde.forEach((t) => alinan.add(t));
      const l = paragrafla(satirla(icinde), { ...kutu, sol: kutu.sol + 2, sag: kutu.sag - 2 }, genel, true);
      const bosluk = l.length ? [l[0].ust - kutu.ust, kutu.alt - l.at(-1)!.alt] : [0, 0];
      const kenar = {
        ust: yatayVar(r, k),
        alt: yatayVar(r + boyuna, k),
        sol: dikeyVar(k, r),
        sag: dikeyVar(k + enine, r),
      };
      hucreler.push({
        // Hücre kenarına yapışık yazıların küçük girintileri ölçü payıdır.
        paragraflar: l.map(({ p }) => {
          const { sol, ...ote } = p;
          return sol && sol > 9 ? p : { ...ote, ...(sol && sol > 2 && { sol: 3 }) };
        }),
        ...(enine > 1 && { enine }),
        ...(boyuna > 1 && { boyuna }),
        ...(bosluk[0] > 4 && Math.abs(bosluk[0] - bosluk[1]) < 5 && { dikey: 'orta' as const }),
        ...(Object.values(kenar).includes(false) && { kenar }),
      });
    }
    satirlar.push({ hucreler, boy: ys[r + 1] - ys[r] });
  }
  return { xs, ust: ys[0], alt: ys[satir], alinan, satirlar };
}

/** Belgede en çok geçen yazı tipi ve boyu. */
export function genelYazi(sayfalar: YaziliSayfa[]) {
  const say = new Map<string, number>();
  for (const s of sayfalar)
    for (const t of s.yazilar) {
      const k = `${Math.round(t.boy * 2) / 2}|${t.yaziTipi}`;
      say.set(k, (say.get(k) ?? 0) + t.s.length);
    }
  const [boy, yaziTipi] = ([...say].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '11|Calibri').split('|');
  return { boy: +boy, yaziTipi };
}

export function bolumYap(s: YaziliSayfa, genel: { boy: number; yaziTipi: string }): Bolum {
  let kalan = s.yazilar;
  const parcalar: { ust: number; alt: number; blok: Blok; x?: number }[] = [];
  const bulunan = tablolar(s.cizgiler).flatMap((g) => tabloYap(g, s.yazilar, genel) ?? []);
  // Boş çerçeveler ve süsler tablo sayılmaz.
  const gercek = bulunan.filter((t) => t.alinan.size);
  for (const t of gercek) kalan = kalan.filter((y) => !t.alinan.has(y));
  const satirlar = satirla(kalan);

  const solUc = Math.min(s.en * 0.25, ...satirlar.map((l) => l.x), ...gercek.map((t) => t.xs[0]));
  const sagUc = Math.max(...satirlar.map((l) => l.sag), ...gercek.map((t) => t.xs.at(-1)!), s.en / 2);
  const sol = Math.max(14, solUc);
  // Kısa satırlı sayfada sağ kenar bilinemez, soldakiyle aynı sayılır.
  const sag = Math.max(14, s.en - sagUc < sol + 20 ? s.en - sagUc : sol);
  const kutu = { sol, sag: s.en - sag, ust: 0, alt: s.boy };
  for (const { p, ust, alt } of paragrafla(satirlar, kutu, genel)) parcalar.push({ ust, alt, blok: p });
  for (const t of gercek)
    parcalar.push({
      ust: t.ust,
      alt: t.alt,
      blok: {
        tur: 'tablo',
        sik: true,
        enler: t.xs.slice(1).map((x, i) => x - t.xs[i]),
        sol: t.xs[0] - sol,
        satirlar: t.satirlar,
      },
    });
  parcalar.sort((a, b) => a.ust - b.ust);

  const ustKenar = Math.max(14, Math.min(parcalar[0]?.ust ?? 57, 110));
  const altUc = Math.max(0, ...parcalar.map((p) => p.alt));
  let y = ustKenar;
  const bloklar: Blok[] = [];
  for (const { ust, alt, blok } of parcalar) {
    // Yazı tipi farkları sayfayı taşırmasın diye boşluklar biraz kısılır.
    const bosluk = Math.max(0, ust - y);
    const once = Math.round(bosluk * (bosluk > 40 ? 0.85 : 0.95));
    if (blok.tur === 'paragraf') bloklar.push(once >= 2 ? { ...blok, once } : blok);
    else {
      if (once >= 4) bloklar.push({ tur: 'paragraf', kosular: [], satir: once });
      bloklar.push(blok);
    }
    y = Math.max(y, alt);
  }
  // Alttaki payın bir bölümü taşmaya ayrılır.
  const altKenar = Math.max(14, Math.min(57, s.boy - altUc - 40));
  return { en: s.en, boy: s.boy, kenar: { ust: ustKenar, alt: altKenar, sol, sag }, bloklar };
}
