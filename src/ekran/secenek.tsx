// Araçların ortak kullandığı seçenek satırı ve parola sorusu.
import { type FormEvent, type ReactNode, useState } from 'react';
import { Dugme, GIRDI, Simge, UYARI } from './ortak';

/** pdf.js parola istediğinde ya da parola yanlış olduğunda bu hatayı verir. */
export const parolaHatasiMi = (e: unknown) => e instanceof Error && e.name === 'PasswordException';

export function Secenek(p: {
  ad: string;
  yazi: string;
  secili: boolean;
  sec: () => void;
  kapali?: boolean;
  children?: ReactNode;
}) {
  return (
    <label className={`flex items-start gap-3 py-1.75 ${p.kapali ? 'opacity-60' : 'cursor-pointer'}`}>
      <input
        type="radio"
        name={p.ad}
        className="mt-0.75 size-5 shrink-0 accent-vurgu"
        checked={p.secili}
        disabled={p.kapali}
        onChange={p.sec}
      />
      <span>
        {p.yazi}
        {p.children && <span className="block text-[15px] text-soluk">{p.children}</span>}
      </span>
    </label>
  );
}

export function ParolaKutusu(p: { dosya: File; ac: (parola: string) => Promise<void>; vazgec: () => void }) {
  const [parola, setParola] = useState('');
  const [hata, setHata] = useState('');
  const [bekle, setBekle] = useState(false);
  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    setBekle(true);
    setHata('');
    try {
      await p.ac(parola);
    } catch (h) {
      setHata(parolaHatasiMi(h) ? 'Parola yanlış, yeniden deneyin.' : 'Bu dosya parolasıyla da açılamadı.');
      setBekle(false);
    }
  };
  return (
    <form
      onSubmit={gonder}
      className="mb-5 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-md border border-uyari-cizgi bg-uyari px-4 py-3 text-uyari-yazi"
      data-test="parola"
    >
      <Simge yollar={UYARI} boy={22} />
      <span className="flex-[1_1_260px]">
        <b className="font-semibold">{p.dosya.name}</b> parolalı. Eklemek için parolasını yazın.
        {hata && (
          <span role="alert" className="block font-semibold">
            {hata}
          </span>
        )}
      </span>
      <input
        type="password"
        aria-label={`${p.dosya.name} parolası`}
        autoComplete="off"
        autoFocus
        className={`${GIRDI} w-42.5! text-yazi`}
        value={parola}
        onChange={(e) => setParola(e.target.value)}
      />
      <Dugme type="submit" className="text-yazi" disabled={!parola || bekle}>
        Aç
      </Dugme>
      <Dugme className="text-yazi" onClick={p.vazgec}>
        Vazgeç
      </Dugme>
    </form>
  );
}
