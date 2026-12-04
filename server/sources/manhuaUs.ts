import { MadaraSource } from './madaraSource.js';

/** ManhuaUS — Madara theme. Override `this.sel` / `this.mangaPath` here if the site customises it. */
export class ManhuaUs extends MadaraSource {
  readonly id = 'manhuaUs';
  readonly name = 'ManhuaUS';
  readonly tier = 'extra';
}
