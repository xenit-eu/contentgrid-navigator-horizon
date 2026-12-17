import { type ProfileEntity } from "@contentgrid/navigator-data";
import { IconBadge, type IconBadgeProps } from "@contentgrid/ui";
import { resolveEntityCardIcon, useEntityDisplayPreferences } from "../../preferences";

export interface EntityIconBadgeProps {
  readonly profile: ProfileEntity;
  readonly variant?: IconBadgeProps["variant"];
  /** Called when the badge is clicked. Omitting it renders a non-interactive badge. */
  readonly onClick?: () => void;
  /** A border and an icon in the entity's color instead of a solid fill (see `IconBadge`). */
  readonly outlined?: boolean;
  /** The icon in the entity's color on a soft tint of it (see `IconBadge`). */
  readonly tinted?: boolean;
  /** Overrides the default accessible label (the entity's plural name) — e.g. to describe
   * what clicking the badge does, when it's used as a popover trigger. */
  readonly "aria-label"?: string;
}

/**
 * An entity's icon badge — icon and color come from that entity's display preferences
 * (`@contentgrid/features/preferences`), so callers only decide the size and what a click
 * does.
 */
export function EntityIconBadge({
  profile,
  variant,
  onClick,
  outlined = false,
  tinted = false,
  "aria-label": ariaLabel,
}: Readonly<EntityIconBadgeProps>) {
  const { preferences } = useEntityDisplayPreferences(profile);
  const EntityIcon = resolveEntityCardIcon(preferences.icon);

  return (
    <IconBadge
      icon={<EntityIcon aria-hidden />}
      color={preferences.color}
      variant={variant}
      onClick={onClick}
      aria-label={ariaLabel ?? (onClick ? profile.pluralName : undefined)}
      outlined={outlined}
      tinted={tinted}
    />
  );
}
