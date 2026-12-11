import { CheckIcon } from "@phosphor-icons/react";
import { type ProfileEntity, useLoadedProfileEntities } from "@contentgrid/navigator-data";
import { EntityIconBadge } from "../layout";
import type { RequiredFieldsProgress } from "./create-entity-item-container";
import { CreateEntityItemProfileSelector } from "./create-entity-item-profile-selector";

/** The icon's color when the entity has no color of its own: the brand color. */
const FALLBACK_ICON_COLOR = "var(--primary)";

export interface CreateEntityItemHeaderProps {
  readonly profile: ProfileEntity;
  /** Called with another creatable entity picked in the "Type" dropdown. */
  readonly onProfileChange: (profile: ProfileEntity) => void;
  /** How many of the form's required fields are filled; the header shows how many are left. */
  readonly requiredFieldsProgress?: RequiredFieldsProgress;
}

/**
 * What the create page shows above the form. First the entity's icon, then "Create" above the
 * page's title "New <entity>". The icon uses the entity's color, or the brand color when it has
 * none. At the right, lined up with the form's right edge, a "Type" dropdown for switching to
 * another creatable entity (only when there is one). Below that, one row says what switching the
 * type does and, under the dropdown, how many required fields are still empty; a bar as wide as
 * the form shows the same progress right above the first field.
 */
export function CreateEntityItemHeader({
  profile,
  onProfileChange,
  requiredFieldsProgress,
}: Readonly<CreateEntityItemHeaderProps>) {
  const { profiles } = useLoadedProfileEntities();
  const creatableProfiles = profiles.filter(({ createTemplate }) => createTemplate !== null);
  const canChangeType = creatableProfiles.some(({ name }) => name !== profile.name);
  const hasRequiredFields =
    requiredFieldsProgress !== undefined && requiredFieldsProgress.total > 0;

  return (
    <div data-slot="create-entity-item-header" className="flex max-w-xl flex-col gap-3">
      <div className="flex items-start gap-4">
        <EntityIconBadge
          profile={profile}
          variant="lg"
          tinted
          fallbackColor={FALLBACK_ICON_COLOR}
          className="shrink-0 rounded-xl ring-1 ring-current/30"
        />
        <div className="flex min-w-0 flex-col items-start gap-0.5">
          <p className="text-[11px] leading-none font-bold tracking-[0.2em] uppercase">Create</p>
          <h1 className="text-2xl leading-tight font-semibold tracking-tight">
            New {profile.title}
          </h1>
        </div>
        {canChangeType && (
          <div className="ml-auto self-end">
            <CreateEntityItemProfileSelector
              profiles={creatableProfiles}
              selectedProfile={profile}
              onSelect={onProfileChange}
            />
          </div>
        )}
      </div>

      {(canChangeType || hasRequiredFields) && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs leading-snug text-muted-foreground">
          {canChangeType && <p>Switching the type starts a new, empty form.</p>}
          {hasRequiredFields && <RequiredFieldsStatus {...requiredFieldsProgress} />}
        </div>
      )}

      {hasRequiredFields && <RequiredFieldsProgressBar {...requiredFieldsProgress} />}
    </div>
  );
}

/** Above this many required fields, the segments would be too thin to tell apart. */
const MAX_SEGMENTS = 8;

/** "1 required field left", or a check when all are filled. */
function RequiredFieldsStatus({ filled, total }: Readonly<RequiredFieldsProgress>) {
  const remaining = total - filled;

  if (remaining === 0) {
    return (
      <span className="ml-auto flex items-center gap-1.5">
        <CheckIcon aria-hidden />
        All required fields filled
      </span>
    );
  }
  return (
    <span className="ml-auto">
      {remaining === 1 ? "1 required field left" : `${remaining} required fields left`}
    </span>
  );
}

/**
 * A bar as wide as the form, right above its first field, that fills up: one segment per required
 * field, filled ones in color, or one continuous bar when there are many.
 */
function RequiredFieldsProgressBar({ filled, total }: Readonly<RequiredFieldsProgress>) {
  return (
    <div
      role="progressbar"
      aria-label="Required fields filled"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={filled}
      className="flex gap-1"
    >
      {total > MAX_SEGMENTS ? (
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-border">
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${(filled / total) * 100}%` }}
          />
        </div>
      ) : (
        Array.from({ length: total }, (_, index) => (
          <div
            key={index}
            className={`h-1 flex-1 rounded-full transition-colors ${index < filled ? "bg-primary" : "bg-border"}`}
          />
        ))
      )}
    </div>
  );
}
