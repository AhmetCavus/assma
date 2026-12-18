import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isRunning, toApiError, type JobKind, type JobSummary } from "@assma/shared";
import { projectsChanged } from "./projects";
import type { Session } from "./session";

const CHANGED = "assma:jobs-changed";
/** While something runs the list is checked often; otherwise rarely, for other devices. */
const BUSY_MS = 4000;
const QUIET_MS = 30_000;

/** A page started or finished with a job: check the list now instead of at the next tick. */
export function jobsChanged(): void {
  window.dispatchEvent(new Event(CHANGED));
}

type Jobs = {
  jobs: JobSummary[];
  /** False until the list was loaded once, so pages do not mistake "unknown" for "none". */
  ready: boolean;
  /** The newest job of this kind (and subject), running or finished. */
  latest: (kind: JobKind, subject?: string | null) => JobSummary | null;
  /** Finished jobs the person has not been told about yet, newest first. */
  unseen: JobSummary[];
  markSeen: (id: string) => void;
};

const JobsContext = createContext<Jobs | null>(null);

/**
 * The person's background model jobs, shared by every page and the assistant. A job keeps
 * running when its page is left; this list is how the workspace learns that it finished.
 */
export function JobsProvider({ session, children }: { session: Session; children: ReactNode }) {
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [ready, setReady] = useState(false);
  const previous = useRef(new Map<string, JobSummary["state"]>());
  const { api, signOut } = session;

  const load = useCallback(async () => {
    try {
      const next = await api.jobs();
      // A fit that just finished changes the project lists (scores, sidebar).
      if (
        next.some(
          (job) =>
            job.kind === "fit" &&
            job.state === "done" &&
            previous.current.has(job.id) &&
            previous.current.get(job.id) !== "done",
        )
      ) {
        projectsChanged();
      }
      previous.current = new Map(next.map((job) => [job.id, job.state]));
      setJobs(next);
      setReady(true);
      return next;
    } catch (failure) {
      if (toApiError(failure).isUnauthorized) {
        signOut();
      }
      return null;
    }
  }, [api, signOut]);

  useEffect(() => {
    let active = true;
    let timer = 0;
    const schedule = (list: JobSummary[] | null) => {
      if (!active) {
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => void load().then(schedule),
        list?.some(isRunning) ? BUSY_MS : QUIET_MS,
      );
    };
    const now = () => void load().then(schedule);
    const visible = () => document.visibilityState === "visible" && now();
    now();
    window.addEventListener(CHANGED, now);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener(CHANGED, now);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [load]);

  const markSeen = useCallback(
    (id: string) => {
      setJobs((current) => current.map((job) => (job.id === id ? { ...job, seen: true } : job)));
      void api.markJobSeen(id).catch(() => undefined);
    },
    [api],
  );

  const value = useMemo<Jobs>(
    () => ({
      jobs,
      ready,
      latest: (kind, subject) =>
        jobs.find(
          (job) => job.kind === kind && (subject === undefined || job.subject === subject),
        ) ?? null,
      unseen: jobs.filter((job) => job.notify && !job.seen && !isRunning(job)),
      markSeen,
    }),
    [jobs, ready, markSeen],
  );

  return <JobsContext.Provider value={value}>{children}</JobsContext.Provider>;
}

export function useJobs(): Jobs {
  const jobs = useContext(JobsContext);
  if (!jobs) {
    throw new Error("useJobs needs a JobsProvider");
  }
  return jobs;
}

/** Where the result of a finished job is looked at. */
export function jobPath(job: Pick<JobSummary, "kind" | "subject">): string {
  switch (job.kind) {
    case "cv":
      return "/experience/import";
    case "listing":
      return job.subject ? `/projects/${job.subject}/edit` : "/projects";
    case "fit":
      return job.subject ? `/projects/${job.subject}` : "/projects";
    case "translation":
      return "/cv";
    default:
      return "/dashboard";
  }
}
