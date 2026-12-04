import { MangaStreamSource } from './mangaStreamSource.js';

/**
 * LelManga (www.lelmanga.com) — Popular French scanlation site (MangaStream theme).
 */
export class LelManga extends MangaStreamSource {
  readonly id = 'lelManga';
  readonly name = 'LelManga';
  readonly lang = 'fr' as const;
  readonly tier = 'primary' as const;
}
