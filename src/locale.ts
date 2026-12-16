/** Provides locale state, language resolution, and message formatting. */

export type Messages = Readonly<Record<string, string | undefined>>;
export type MessageParameters = Readonly<Record<string, string | number>>;
export type Translator = (key: string, parameters?: MessageParameters) => string;

export interface LocaleScope {
  readonly locale: string;
  setLocale(locale: string): void;
  subscribe(listener: (locale: string) => void): () => void;
}

export function createLocaleScope(initial = 'en'): LocaleScope {
  let locale = initial;
  const listeners = new Set<(locale: string) => void>();
  return {
    get locale() {
      return locale;
    },
    setLocale(next: string) {
      if (next === locale) return;
      locale = next;
      for (const listener of listeners) listener(next);
    },
    subscribe(listener: (locale: string) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function createLocaleResolver<L extends string>(languages: readonly L[], fallback: L) {
  const supported = new Set(languages);
  if (!supported.has(fallback)) throw new RangeError('Unsupported fallback language');
  const cache = new Map<string, Readonly<{ locale: string; language: L }>>();
  return (requested: string = fallback) => {
    const cached = cache.get(requested);
    if (cached) return cached;
    let locale: string = fallback;
    let language = fallback;
    try {
      const [canonical] = Intl.getCanonicalLocales(requested.replace(/_/g, '-'));
      const primary = canonical?.split('-')[0] as L;
      if (supported.has(primary)) {
        locale = canonical;
        language = primary;
      }
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
    const result = Object.freeze({ locale, language });
    if (cache.size >= 64) cache.clear();
    cache.set(requested, result);
    return result;
  };
}

export function createMessageFormatter(
  catalog: ReadonlyMap<string, string>,
  overrides?: Messages,
): Translator {
  return (key, parameters) => {
    const override =
      overrides && Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : undefined;
    const message = override ?? catalog.get(key) ?? key;
    if (!parameters) return message;
    return message.replace(/\{([^{}]+)\}/g, (token, name: string) =>
      Object.prototype.hasOwnProperty.call(parameters, name) ? String(parameters[name]) : token,
    );
  };
}
