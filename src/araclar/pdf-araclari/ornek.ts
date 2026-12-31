// "Dene" düğmesinin açtığı belgeler. Taranmış kâğıt gibi görünen örnek sayfalardır, gerçek bilgi içermez.
import { PDFDocument } from '@cantoo/pdf-lib';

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
const kart = (c: Cizim, foto: boolean) => {
  c.fillStyle = '#e4ecf6';
  c.strokeStyle = '#8d97a5';
  c.lineWidth = 10;
  c.beginPath();
  c.roundRect(300, 420, 1054, 660, 40);
  c.fill();
  c.stroke();
  c.fillStyle = '#8d97a5';
  if (foto) c.fillRect(390, 540, 260, 340);
  for (const [i, en] of [480, 400, 440].entries()) c.fillRect(foto ? 740 : 390, 560 + i * 130, en, 34);
};
const metin = (c: Cizim) => cizgiler(c, 520, [1190, 1090, 1190, 960, 1190, 1130, 1190, 500]);
const tablo = (c: Cizim) => {
  c.strokeStyle = '#8d97a5';
  c.lineWidth = 8;
  for (let i = 0; i <= 6; i++) c.strokeRect(230, 520, 1194, i * 200);
  c.strokeRect(230, 520, 460, 1200);
};

const BELGELER: [string, ((c: Cizim) => void)[]][] = [
  ['Örnek kimlik fotokopisi', [(c) => kart(c, true), (c) => kart(c, false)]],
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

export async function ornekDosyalar(): Promise<File[]> {
  const doku = kagitDokusu();
  return Promise.all(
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
}
