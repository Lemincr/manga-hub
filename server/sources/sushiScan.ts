import { MangaStreamSource } from './mangaStreamSource.js';

/**
 * SushiScan (sushiscan.net) — Popular French scanlation site (MangaStream theme).
 * Uses `/catalogue/` instead of `/manga/`.
 */
export class SushiScan extends MangaStreamSource {
  readonly id = 'sushiScan';
  readonly name = 'SushiScan';
  readonly lang = 'fr' as const;
  readonly tier = 'primary' as const;

  constructor() {
    super();
    this.mangaPath = '/catalogue/';
    this.latestPath = (page: number) => `/catalogue/?page=${page}&order=update`;
  }
}
