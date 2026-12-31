// "Dene" düğmesinin açtığı belgeler: iki fotoğraf, taranmış gibi görünen sayfalar ve yazılı bir dilekçe.
// Hepsi örnektir, gerçek bilgi içermez.
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';

const EN = 1654;
const BOY = 2339;
type Cizim = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function kagitDokusu() {
  const t = new OffscreenCanvas(256, 256);
  const c = t.getContext('2d')!;
  const r = c.createImageData(256, 256);
  for (let i = 0; i < r.data.length; i += 4) {
    r.data.fill(232 + Math.random() * 23, i, i + 3);
    r.data[i + 3] = 255;
  }
  c.putImageData(r, 0, 0);
  return t;
}
const cizgiler = (c: Cizim, y: number, enler: number[]) => {
  c.fillStyle = '#8d97a5';
  enler.forEach((en, i) => c.fillRect(230, y + i * 150, en, 26));
};
const yazi = (c: Cizim, metin: string, y: number, boy = 76) => {
  c.fillStyle = '#39465a';
  c.textAlign = 'center';
  c.font = `600 ${boy}px "Segoe UI", sans-serif`;
  c.fillText(metin, EN / 2, y);
};
/** Telefonla çekilmiş kimlik gibi görünen yatay fotoğraf. */
async function kimlik(foto: boolean): Promise<Blob> {
  const t = new OffscreenCanvas(1600, 1200);
  const c = t.getContext('2d', { alpha: false })!;
  c.fillStyle = '#c9d2de';
  c.fillRect(0, 0, 1600, 1200);
  c.fillStyle = '#f6f8fb';
  c.strokeStyle = '#8d97a5';
  c.lineWidth = 8;
  c.beginPath();
  c.roundRect(250, 260, 1100, 680, 40);
  c.fill();
  c.stroke();
  c.fillStyle = '#39465a';
  c.font = '600 58px "Segoe UI", sans-serif';
  c.fillText('ÖRNEK KİMLİK', 330, 370);
  c.fillStyle = '#8d97a5';
  if (foto) c.fillRect(330, 440, 270, 350);
  for (const [i, en] of [520, 560, 430, 490].entries()) c.fillRect(foto ? 680 : 330, 450 + i * 95, en, 30);
  return t.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
}
const metin = (c: Cizim) => cizgiler(c, 520, [1190, 1090, 1190, 960, 1190, 1130, 1190, 500]);
const tablo = (c: Cizim) => {
  c.strokeStyle = '#8d97a5';
  c.lineWidth = 8;
  for (let i = 0; i <= 6; i++) c.strokeRect(230, 520, 1194, i * 200);
  c.strokeRect(230, 520, 460, 1200);
};

const BELGELER: [string, ((c: Cizim) => void)[]][] = [
  [
    'Örnek diploma',
    [
      (c) => {
        c.strokeStyle = '#8d97a5';
        c.lineWidth = 14;
        c.strokeRect(130, 130, EN - 260, BOY - 260);
        yazi(c, 'DİPLOMA', 620, 130);
        cizgiler(c, 900, [1190, 1190, 1190]);
        c.beginPath();
        c.arc(EN / 2, 1780, 170, 0, 7);
        c.stroke();
      },
      metin,
    ],
  ],
  ['Örnek sağlık raporu', [metin, tablo, tablo, metin]],
];

/** Karartmayı denemek için yazılı bir sayfa. Numaralar kurala uyar ama kimseye ait değildir. */
async function dilekce(): Promise<File> {
  const belge = await PDFDocument.create();
  const [duz, kalin] = [
    await belge.embedFont(StandardFonts.Helvetica),
    await belge.embedFont(StandardFonts.HelveticaBold),
  ];
  const sayfa = belge.addPage([595.28, 841.89]);
  const yaz = (s: string, x: number, y: number, font = duz) => sayfa.drawText(s, { x, y, size: 12, font });
  yaz('Örnek dilekçe', 72, 750, kalin);
  const satirlar = [
    ['T.C. no', '9'.repeat(10) + '0'],
    ['Veli T.C. no', '8'.repeat(10) + '0'],
    ['Telefon', '0500 000 00 00'],
    ['Adres', 'Örnek Mahallesi, Örnek Sokak, No: 1'],
  ];
  satirlar.forEach(([ad, deger], i) => {
    yaz(ad, 72, 700 - i * 24, kalin);
    yaz(deger, 190, 700 - i * 24);
  });
  for (let i = 0; i < 6; i++) yaz('Bu belge bir örnektir, gerçek bilgi içermez.', 72, 570 - i * 22);
  return new File([(await belge.save()) as Uint8Array<ArrayBuffer>], 'Örnek dilekçe.pdf');
}

export async function ornekDosyalar(): Promise<File[]> {
  const doku = kagitDokusu();
  const taranmis = await Promise.all(
    BELGELER.map(async ([ad, sayfalar]) => {
      const belge = await PDFDocument.create();
      for (const [i, ciz] of sayfalar.entries()) {
        const t = new OffscreenCanvas(EN, BOY);
        const c = t.getContext('2d', { alpha: false })!;
        c.fillStyle = c.createPattern(doku, 'repeat')!;
        c.fillRect(0, 0, EN, BOY);
        yazi(c, 'ÖRNEK', 300);
        ciz(c);
        yazi(c, `${ad}, sayfa ${i + 1}`, BOY - 180, 48);
        const jpeg = await (await t.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer();
        const sayfa = belge.addPage([595.28, 841.89]);
        sayfa.drawImage(await belge.embedJpg(jpeg), { x: 0, y: 0, width: 595.28, height: 841.89 });
      }
      return new File([(await belge.save()) as Uint8Array<ArrayBuffer>], `${ad}.pdf`, { type: 'application/pdf' });
    }),
  );
  return [
    new File([await kimlik(true)], 'Örnek kimlik ön yüz.jpg'),
    new File([await kimlik(false)], 'Örnek kimlik arka yüz.jpg'),
    ...taranmis,
    await dilekce(),
  ];
}
