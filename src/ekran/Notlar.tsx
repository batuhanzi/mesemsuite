import type { SurumNotu } from '../ana/guncelleme';
import { bloklar, type Parca } from './bicim';

const Yazi = ({ parcalar }: { parcalar: Parca[] }) =>
  parcalar.map((p, i) =>
    p.tur === 'kalin' ? (
      <b key={i} className="font-semibold">
        {p.metin}
      </b>
    ) : p.tur === 'egik' ? (
      <i key={i}>{p.metin}</i>
    ) : (
      p.metin
    ),
  );

/** Kullanılan sürümden sonra çıkan sürümlerin notları, en yenisi üstte. */
export default function Notlar({ surumler }: { surumler: SurumNotu[] }) {
  return surumler.map((s) => (
    <section key={s.surum} className="border-t border-cizgi py-3 first:border-0 first:pt-0">
      <h3 className="font-semibold">Sürüm {s.surum}</h3>
      {bloklar(s.metin).map((b, i) =>
        b.tur === 'liste' ? (
          <ul key={i} className="mt-2 list-disc space-y-1 pl-5">
            {b.maddeler.map((m, j) => (
              <li key={j}>
                <Yazi parcalar={m} />
              </li>
            ))}
          </ul>
        ) : b.tur === 'baslik' ? (
          <h4 key={i} className="mt-3 font-semibold text-soluk">
            <Yazi parcalar={b.parcalar} />
          </h4>
        ) : (
          <p key={i} className="mt-2 whitespace-pre-line">
            <Yazi parcalar={b.parcalar} />
          </p>
        ),
      )}
    </section>
  ));
}
