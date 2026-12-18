import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

/**
 * The main actions of an editor, at the top right above its cards. The bar stays in view
 * while a long form scrolls; on narrow screens the actions show their icons only, except
 * the one marked `keepLabel`.
 */
export function PageActions({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="page-actions-bar" role="toolbar" aria-label={label}>
      {children}
    </div>
  );
}

/** Icon and label of one action; the label stays readable to screen readers when hidden. */
export function ActionContent({
  icon,
  label,
  keepLabel = false,
}: {
  icon: IconName;
  label: string;
  keepLabel?: boolean;
}) {
  return (
    <>
      <Icon name={icon} size={16} />
      <span className={keepLabel ? "action-label" : "action-label collapsible"}>{label}</span>
    </>
  );
}
