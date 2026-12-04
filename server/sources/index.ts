import type { BaseSource } from './baseSource.js';
import { AsuraScans } from './asuraScans.js';
import { KingOfShojo } from './kingOfShojo.js';
import { ManhuaUs } from './manhuaUs.js';
import { MangaDex } from './mangaDex.js';
import { WeebCentral } from './weebCentral.js';
import { VortexScans } from './vortexScans.js';
import { DemonicScans } from './demonicScans.js';
import { MangaHere } from './mangaHere.js';
import { Mangakakalot } from './mangakakalot.js';
import { BatoTo } from './batoTo.js';
import { ReaperScans } from './reaperScans.js';
import { SushiScan } from './sushiScan.js';
import { LelManga } from './lelManga.js';
import { MangaDexFr } from './mangaDexFr.js';

/**
 * Order = priority within each language (EN: Asura -> King of Shojo -> MangaDex...; FR: SushiScan -> LelManga -> MangaDex VF).
 */
export const sources: BaseSource[] = [
  // English sources
  new AsuraScans(),
  new KingOfShojo(),
  new ManhuaUs(),
  new MangaDex(),
  new WeebCentral(),
  new VortexScans(),
  new DemonicScans(),
  new MangaHere(),
  new Mangakakalot(),
  new BatoTo(),
  new ReaperScans(),
  // French sources (active in Browse/Search when Language = Français)
  new SushiScan(),
  new LelManga(),
  new MangaDexFr(),
];

export const getSource = (id: string): BaseSource => {
  const s = sources.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown source "${id}"`);
  return s;
};
