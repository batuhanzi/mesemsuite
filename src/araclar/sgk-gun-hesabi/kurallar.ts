import veri from './kurallar.json';

/** Mevzuat değişirse yalnızca kurallar.json güncellenir. Meslek grupları kodun ilk dört hanesidir. */
export const KURAL = {
  gerekliGun: veri.gerekliGun,
  yasSiniri: veri.yasSiniri,
  ayriGosterilen: new RegExp(veri.ayriGosterilenAdlar),
  dallar: veri.dallar.map((d) => ({ ...d, benzerAd: new RegExp(d.benzerAd) })),
  meslekGruplari: veri.meslekGruplari as Record<string, string>,
};
