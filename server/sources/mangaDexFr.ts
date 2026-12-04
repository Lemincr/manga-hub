import { MangaDex } from './mangaDex.js';

/**
 * MangaDex VF — Official MangaDex API filtered strictly to French (`fr`) chapters.
 */
export class MangaDexFr extends MangaDex {
  override readonly id = 'mangaDexFr';
  override readonly name = 'MangaDex VF';
  override readonly lang = 'fr' as const;
  override readonly tier = 'primary' as const;
  protected override readonly translatedLang = 'fr' as const;
}
