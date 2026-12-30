import { type Dokum, sureYaz } from './cekirdek';
import { KURAL } from './kurallar';
import { type Ayar, grupla, kodAdi, sayi, sonucla, tarih } from './secim';

/** Yazdırılan sayfa. Ekranda görünmez, temadan etkilenmez. */
export default function Cikti({ dokum, ayar, ad, uyari }: { dokum: Dokum; ayar: Ayar; ad: string; uyari: string[] }) {
  const s = sonucla(dokum, ayar);
  const gruplar = grupla(dokum)
    .map((g) => ({ ...g, yerler: g.yerler.filter((y) => ayar.secili.has(y.key)) }))
    .filter((g) => g.yerler.length);
  const kosullar: [string, string][] = [
    ['Dal', ayar.dal === null ? 'Elle seçildi' : KURAL.dallar[ayar.dal].ad],
    ['Gereken gün', sayi(ayar.gerekli)],
    ['Doğum tarihi', tarih(ayar.dogum) || 'Girilmedi'],
    [`${KURAL.yasSiniri} yaş öncesi`, !ayar.yasKurali ? 'Sayıldı' : ayar.dogum ? 'Sayılmadı' : 'Ayrılamadı'],
  ];
  if (ayar.itibaren) kosullar.push(['Başlangıç sınırı', tarih(ayar.itibaren)]);
  const dusulen = (
    [
      ['Aynı ayda 30 günü aşan', s.dusulen.ay],
      [`${KURAL.yasSiniri} yaşından önceki`, s.dusulen.yas],
      [`${tarih(ayar.itibaren)} öncesindeki`, s.dusulen.tarih],
    ] as const
  ).filter(([, gun]) => gun);

  return (
    <article className="cikti hidden text-[11pt] text-[#111] print:block">
      <h1 className="text-[18pt] font-semibold">SGK gün hesabı</h1>
      <p>
        {ad}
        {dokum.belgeTarihi && `, belge tarihi ${tarih(dokum.belgeTarihi)}`}
      </p>
      <div className="my-5 border-t-2 border-b border-t-[#111] border-b-[#bbb] py-3">
        <b className="text-[24pt] font-semibold">{sayi(s.toplam)} gün</b>
        <span className="ml-4">{sureYaz(s.toplam)}</span>
        <p className="text-[13pt] font-semibold">{s.durum}</p>
      </div>
      {uyari.length > 0 && (
        <ul className="mb-5 border border-[#111] px-3 py-2">
          {uyari.map((u) => (
            <li key={u}>{u}</li>
          ))}
        </ul>
      )}
      <dl className="mb-5 flex flex-wrap gap-x-5 gap-y-3">
        {kosullar.map(([k, v]) => (
          <div key={k} className="flex-1">
            <dt className="text-[10pt] whitespace-nowrap text-[#444]">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <table>
        <thead>
          <tr>
            <th className="w-[56%]">İş yeri</th>
            <th className="w-[28%]">Dönem</th>
            <th className="text-right!">Gün</th>
          </tr>
        </thead>
        {gruplar.map((g) => (
          <tbody key={g.kod}>
            <tr>
              <th colSpan={3} className="pt-4!">
                Sayılan günler: {g.kod ? `${g.kod} ${kodAdi(dokum, g.kod)}` : 'meslek kodu yok'}
              </th>
            </tr>
            {g.yerler.map((y) => (
              <tr key={y.key}>
                <td>
                  {y.ad || 'İş yeri unvanı belgede yok'} ({y.no})
                </td>
                <td>
                  {y.donem.map((q, i) => (
                    <div key={i}>{q.join(' - ')}</div>
                  ))}
                </td>
                <td className="text-right">{sayi(y.gun)}</td>
              </tr>
            ))}
          </tbody>
        ))}
        <tbody className="font-semibold">
          {dusulen.map(([ad, gun]) => (
            <tr key={ad}>
              <td colSpan={2}>{ad}</td>
              <td className="text-right">{sayi(-gun)}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={2}>Toplam</td>
            <td className="text-right">{sayi(s.toplam)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-8 text-[10pt] text-[#444]">
        MESEMSUITE ile hazırlandı. Yalnızca referans amaçlıdır, resmî belge değildir. Son kontrolü belgenin aslından
        yapın.
      </p>
    </article>
  );
}
