import type { Ref } from "react";
import type { ProfileEntity } from "@contentgrid/navigator-data";
import { IconBadgeOptionPickerList } from "@contentgrid/ui";
import { EntityProfileSelector, toEntityProfileOption } from "../layout";

export interface CreateEntityItemProfileSelectorProps {
  /** The creatable entities, in the order to show them. */
  readonly profiles: readonly ProfileEntity[];
  readonly selectedProfile: ProfileEntity;
  /** Called with another creatable entity; the caller opens its create form. */
  readonly onSelect: (profile: ProfileEntity) => void;
  /** The dropdown's button, e.g. for a caller that moves focus back to it. */
  readonly triggerRef?: Ref<HTMLButtonElement>;
}

/** The "Type" dropdown in a create form's header, for switching to another creatable entity. */
export function CreateEntityItemProfileSelector({
  profiles,
  selectedProfile,
  onSelect,
  triggerRef,
}: Readonly<CreateEntityItemProfileSelectorProps>) {
  return (
    <EntityProfileSelector
      profiles={profiles}
      selectedProfile={selectedProfile}
      onSelect={onSelect}
      label="Type"
      triggerRef={triggerRef}
    />
  );
}

interface CreateEntityItemProfileSelectorListProps {
  /** The creatable entities, in the order to show them. */
  readonly profiles: readonly ProfileEntity[];
  readonly selectedProfile?: ProfileEntity;
  readonly onSelect: (profile: ProfileEntity) => void;
  readonly label: string;
}

/** The creatable entities as an always-visible list, for choosing which one to create. */
export function CreateEntityItemProfileSelectorList({
  profiles,
  selectedProfile,
  onSelect,
  label,
}: Readonly<CreateEntityItemProfileSelectorListProps>) {
  return (
    <IconBadgeOptionPickerList
      options={profiles.map((profile) => toEntityProfileOption(profile))}
      selectedOption={selectedProfile && toEntityProfileOption(selectedProfile)}
      onSelect={(option) => {
        const profile = profiles.find(({ name }) => name === option.name);
        if (profile) onSelect(profile);
      }}
      label={label}
    />
  );
}
