import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  translationKey,
  type AssmaApi,
  type CvLanguage,
  type TranslationEntry,
  type TranslationJob,
  type TranslationMap,
} from "@assma/shared";

const POLL_MS = 2000;
const JOB_KEY = (language: CvLanguage) => `assma.translation.job.${language}`;

function storedJob(language: CvLanguage): string | null {
  try {
    return window.sessionStorage.getItem(JOB_KEY(language));
  } catch {
    return null;
  }
}

function storeJob(language: CvLanguage, id: string | null) {
  try {
    if (id) {
      window.sessionStorage.setItem(JOB_KEY(language), id);
    } else {
      window.sessionStorage.removeItem(JOB_KEY(language));
    }
  } catch {
    // Without storage the page just forgets the running job on reload.
  }
}

export type Translations = {
  /** Every stored translation of the language, by source text. */
  map: TranslationMap;
  entries: Map<string, TranslationEntry>;
  loaded: boolean;
  job: TranslationJob | null;
  /** Error code of the last run that failed, until the next one starts. */
  failure: string | null;
  start: (texts: readonly string[]) => Promise<void>;
  cancel: () => Promise<void>;
  edit: (source: string, text: string) => Promise<void>;
  reset: (source: string) => Promise<void>;
};

/**
 * The account's translations into one CV language, and the background run that adds the
 * missing ones. A run keeps going when the person leaves the page; coming back picks it up.
 */
export function useTranslations(
  api: AssmaApi,
  language: CvLanguage,
  enabled: boolean,
  onError: (failure: unknown) => void,
): Translations {
  const [entries, setEntries] = useState<Map<string, TranslationEntry>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [job, setJob] = useState<TranslationJob | null>(null);
  const [total, setTotal] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  // The language on screen: an answer for another one arrived too late and is dropped.
  const shown = useRef(language);
  shown.current = language;

  const reload = useCallback(async () => {
    const list = await api.translations(language);
    if (shown.current !== language) {
      return;
    }
    setEntries(new Map(list.map((entry) => [translationKey(entry.source), entry])));
    setLoaded(true);
  }, [api, language]);

  useEffect(() => {
    setLoaded(false);
    setEntries(new Map());
    setJob(null);
    setFailure(null);
    if (!enabled) {
      return;
    }
    let active = true;
    reload().catch((error: unknown) => active && onError(error));
    const running = storedJob(language);
    if (running) {
      api
        .translationJob(running)
        .then((found) => active && setJob(found))
        .catch(() => storeJob(language, null));
    }
    return () => {
      active = false;
    };
  }, [api, language, enabled, reload]);

  const jobId = job && (job.state === "queued" || job.state === "reading") ? job.id : null;
  useEffect(() => {
    if (!jobId) {
      return;
    }
    let active = true;
    const timer = window.setInterval(() => {
      api
        .translationJob(jobId)
        .then(async (next) => {
          if (!active) {
            return;
          }
          setJob(next);
          if (next.state === "done" || next.state === "failed") {
            storeJob(language, null);
            setFailure(next.state === "failed" ? (next.error ?? "unreadable") : null);
            // Parts finished before a failure are stored, so both cases reload.
            await reload();
          } else if (next.done > 0) {
            await reload();
          }
        })
        .catch(() => {
          if (active) {
            storeJob(language, null);
            setJob(null);
          }
        });
    }, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [api, jobId, language, reload]);

  const map = useMemo(
    () => Object.fromEntries([...entries].map(([source, entry]) => [source, entry.text])),
    [entries],
  );

  return {
    map,
    entries,
    loaded,
    job: job && total && job.total === 0 ? { ...job, total } : job,
    failure,
    start: async (texts) => {
      setFailure(null);
      try {
        const { job: started } = await api.translate(language, { texts: [...texts] });
        storeJob(language, started?.id ?? null);
        if (shown.current !== language) {
          return;
        }
        setJob(started);
        setTotal(started?.total ?? 0);
        if (!started) {
          await reload();
        }
      } catch (error) {
        onError(error);
      }
    },
    cancel: async () => {
      if (!jobId) {
        return;
      }
      try {
        await api.cancelTranslation(jobId);
      } catch {
        // Already finished or gone.
      }
      storeJob(language, null);
      setJob(null);
      await reload().catch(onError);
    },
    edit: async (source, text) => {
      try {
        const entry = await api.editTranslation(language, { source, text });
        if (shown.current !== language) {
          return;
        }
        setEntries((current) => new Map(current).set(translationKey(entry.source), entry));
      } catch (error) {
        onError(error);
      }
    },
    reset: async (source) => {
      try {
        await api.resetTranslation(language, source);
        if (shown.current !== language) {
          return;
        }
        setEntries((current) => {
          const next = new Map(current);
          next.delete(translationKey(source));
          return next;
        });
      } catch (error) {
        onError(error);
      }
    },
  };
}
