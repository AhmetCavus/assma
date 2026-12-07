import type { Project } from "@assma/shared";
import type { Preferences } from "../lib/preferences";
import { linkHandler } from "../lib/router";

/** The listing's link as page metadata; without one, a way to add it. */
export function ProjectLink({
  project,
  preferences,
}: {
  project: Project;
  preferences: Preferences;
}) {
  const text = preferences.copy.common;
  const edit = `/projects/${project.id}/edit`;
  return (
    <p className="project-link muted small">
      <span>{text.projectLink}:</span>{" "}
      {project.sourceUrl ? (
        <a href={project.sourceUrl} target="_blank" rel="noopener noreferrer">
          {project.sourceUrl}
        </a>
      ) : (
        <>
          {text.noProjectLink} ·{" "}
          <a className="link" href={edit} onClick={linkHandler(edit)}>
            {text.addProjectLink}
          </a>
        </>
      )}
    </p>
  );
}
