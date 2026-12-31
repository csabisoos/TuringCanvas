/**
 * Pumping Lemma Proof Game Domain Types
 */

export interface LanguageDef {
  id: string;
  /** ^ raises what follows: one character, or several in brackets. */
  name: string;
  alphabet: string[];
  isInLanguage: (w: string) => boolean;
  /** Why a word is or is not in the language, as a sentence. */
  explain: (w: string) => string;
  /** A word of the language with at least m letters that proves it. */
  generateString: (m: number) => string;
}

export interface RegularPartition {
  x: string;
  y: string;
  z: string;
}

export interface CFPartition {
  u: string;
  v: string;
  x: string;
  y: string;
  z: string;
}
