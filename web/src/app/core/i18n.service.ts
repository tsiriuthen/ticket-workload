import { Injectable, signal } from '@angular/core';
import { MESSAGES, type Lang, type MessageKey } from './messages';

const STORAGE_KEY = 'tw.lang';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'th' || saved === 'en') return saved;
  } catch {
    // storage may be unavailable
  }
  return 'th';
}

/** Thai and English screen text (REQ-001 BR-20, AC-18). Reading `t()` in a template follows the language signal. */
@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly lang = signal<Lang>(initialLang());

  constructor() {
    document.documentElement.lang = this.lang();
  }

  t(key: MessageKey): string {
    return MESSAGES[this.lang()][key];
  }

  /** Text for an error or field code from the API; unknown codes fall back to a generic message. */
  code(prefix: 'error' | 'field', code: string | undefined): string {
    const key = `${prefix}.${code}` as MessageKey;
    return MESSAGES[this.lang()][key] ?? MESSAGES[this.lang()][prefix === 'error' ? 'error.UNKNOWN' : 'error.VALIDATION_FAILED'];
  }

  locale(): string {
    return this.lang() === 'th' ? 'th-TH' : 'en-GB';
  }

  setLang(lang: Lang): void {
    this.lang.set(lang);
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // keep the in-memory choice
    }
  }
}
