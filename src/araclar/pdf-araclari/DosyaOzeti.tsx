import AyrintiKutusu, { DosyaYeri } from '../../ekran/AyrintiKutusu';
import { boyutYaz } from '../../ekran/boyut';

interface Satir {
  id: string;
  dosya: File;
  sayfa: number;
}

/** "4 dosya, 14 sayfa" yazısı. Fare üstüne gelince ayrıntılar açılır, tıklanınca açık kalır. */
export default function DosyaOzeti({ dosyalar, ornek }: { dosyalar: Satir[]; ornek: boolean }) {
  const ozet = `${dosyalar.length} dosya, ${dosyalar.reduce((a, d) => a + d.sayfa, 0)} sayfa`;
  return (
    <AyrintiKutusu
      sabitlenir
      tetik={
        <button
          type="button"
          className="cursor-pointer underline decoration-dotted decoration-1 underline-offset-4 hover:text-yazi"
          data-test="ozet"
        >
          {ozet}
        </button>
      }
    >
      <p>
        <b className="font-semibold">{ozet}</b>{' '}
        <span className="text-soluk">(toplam {boyutYaz(dosyalar.reduce((a, d) => a + d.dosya.size, 0))})</span>
      </p>
      <ul className="mt-2 divide-y divide-cizgi border-t border-cizgi">
        {dosyalar.map((d) => (
          <li key={d.id} className="py-2">
            <span className="block wrap-anywhere">{d.dosya.name}</span>
            <DosyaYeri dosya={d.dosya} ornek={ornek} />
            <span className="block text-[15px] text-soluk">
              {d.sayfa} sayfa, {boyutYaz(d.dosya.size)}
            </span>
          </li>
        ))}
      </ul>
    </AyrintiKutusu>
  );
}
