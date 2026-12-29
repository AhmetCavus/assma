import {
  CV_CONTACT_LINES,
  type Copy,
  type CvContactLine,
  type CvHeader,
  type ExperienceProfile,
} from "@assma/shared";
import { PROFILE_HEADER } from "../lib/cvDraft";

const FIELDS = ["name", "headline", "email", "phone", "address", "website"] as const;
type HeaderField = (typeof FIELDS)[number];

const INPUT: Record<Exclude<HeaderField, "address">, { type: string; autoComplete: string }> = {
  name: { type: "text", autoComplete: "name" },
  headline: { type: "text", autoComplete: "organization-title" },
  email: { type: "email", autoComplete: "email" },
  phone: { type: "tel", autoComplete: "tel" },
  website: { type: "url", autoComplete: "url" },
};

/** How many fields and hidden lines differ from the profile. */
export function headerChanges(header: CvHeader | null): number {
  return header ? FIELDS.filter((field) => header[field].trim()).length + header.hidden.length : 0;
}

/**
 * The CV's own name, job title and contact lines. Each field shows the profile's value as its
 * placeholder, so an empty field visibly follows the profile.
 */
export function CvHeaderFields({
  header,
  profile,
  errors,
  text,
  labels,
  onChange,
}: {
  header: CvHeader | null;
  profile: ExperienceProfile;
  errors: Record<string, string>;
  text: Copy["cv"];
  labels: Copy["experience"];
  onChange: (header: CvHeader | null) => void;
}) {
  const current = header ?? PROFILE_HEADER;
  const set = (change: Partial<CvHeader>) => onChange({ ...current, ...change });
  const toggle = (line: CvContactLine, shown: boolean) =>
    set({
      hidden: shown
        ? current.hidden.filter((entry) => entry !== line)
        : CV_CONTACT_LINES.filter((entry) => entry === line || current.hidden.includes(entry)),
    });
  return (
    <div className="cv-header-fields">
      <p className="small muted">{text.headerHint}</p>
      <div className="form compact">
        {FIELDS.map((field) => {
          const line = (CV_CONTACT_LINES as readonly string[]).includes(field)
            ? (field as CvContactLine)
            : null;
          const hidden = line !== null && current.hidden.includes(line);
          const error = errors[field];
          const shared = {
            value: current[field],
            placeholder: profile[field],
            disabled: hidden,
            "aria-invalid": error ? true : undefined,
            "aria-describedby": error ? `cv-header-${field}-error` : undefined,
          };
          return (
            <div key={field} className="cv-header-field">
              <label>
                {labels[field]}
                {field === "address" ? (
                  <textarea
                    {...shared}
                    rows={3}
                    autoComplete="street-address"
                    onChange={(event) => set({ address: event.target.value })}
                  />
                ) : (
                  <input
                    {...shared}
                    type={INPUT[field].type}
                    autoComplete={INPUT[field].autoComplete}
                    onChange={(event) => set({ [field]: event.target.value })}
                  />
                )}
              </label>
              {error && (
                <span id={`cv-header-${field}-error`} className="field-error" role="alert">
                  {error}
                </span>
              )}
              {line && (
                <label className="checkbox small">
                  <input
                    type="checkbox"
                    checked={!hidden}
                    onChange={(event) => toggle(line, event.target.checked)}
                  />
                  {text.showOnCv}
                </label>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="pill tertiary"
        onClick={() => onChange(null)}
        disabled={headerChanges(header) === 0}
      >
        {text.resetHeader}
      </button>
    </div>
  );
}
