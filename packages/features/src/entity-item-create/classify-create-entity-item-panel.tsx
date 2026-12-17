import { useId, useState } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { type ProfileEntity, useLoadedProfileEntities } from "@contentgrid/navigator-data";
import { Button, Card, CardContent, CardFooter, CardHeader, FileUploadZone } from "@contentgrid/ui";
import { LoadingPage } from "../app-info-pages";
import { CreateEntityItemProfileSelectorList } from "./create-entity-item-profile-selector";
import { useCreateEntityItemState } from "./state/create-entity-item-state";

export interface ClassifyCreateEntityItemPanelProps {
  /** Called on "Continue" with the chosen entity; the caller opens its create form. */
  readonly onSelect: (profile: ProfileEntity) => void;
  readonly onCancel: () => void;
}

/**
 * The general "Create Item" page: choose the entity to create and optionally attach a file,
 * which the chosen entity's create form picks up from `useCreateEntityItemState`.
 */
export function ClassifyCreateEntityItemPanel({
  onSelect,
  onCancel,
}: Readonly<ClassifyCreateEntityItemPanelProps>) {
  const { profiles: loadedProfiles, isLoading } = useLoadedProfileEntities();
  const profiles = loadedProfiles.filter((profile) => profile.createTemplate !== null);
  const initialFile = useCreateEntityItemState((state) => state.initialFile);
  const setInitialFile = useCreateEntityItemState((state) => state.setInitialFile);
  const [selectedProfile, setSelectedProfile] = useState<ProfileEntity>();
  const fileHelpId = useId();

  if (isLoading) return <LoadingPage />;

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-6">
      <Card className="w-full max-w-xl">
        {/* One hgroup in the header's two-row grid: no gap, or the empty second row adds space. */}
        <CardHeader className="gap-0">
          <hgroup className="flex flex-col gap-1">
            <p className="overline-label text-eyebrow">Create</p>
            <h1 className="text-page-title leading-tight font-semibold">New item</h1>
            <p className="text-ui text-muted-foreground">Choose what you want to create.</p>
          </hgroup>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          {profiles.length === 0 ? (
            <p className="text-ui text-muted-foreground">There is nothing you can create.</p>
          ) : (
            <>
              <CreateEntityItemProfileSelectorList
                profiles={profiles}
                selectedProfile={selectedProfile}
                onSelect={setSelectedProfile}
                label="Type"
                description="Only types you are allowed to create are listed."
                searchPlaceholder="Search types…"
              />

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-ui font-semibold">
                  File <span className="font-normal text-muted-foreground">(optional)</span>
                </legend>
                <FileUploadZone
                  file={initialFile}
                  onFileChange={setInitialFile}
                  aria-describedby={fileHelpId}
                />
                <p id={fileHelpId} className="text-xs text-muted-foreground">
                  The file is attached to the first file field of the new item.
                </p>
              </fieldset>
            </>
          )}
        </CardContent>

        <CardFooter className="justify-between gap-2 border-t">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            disabled={!selectedProfile}
            onClick={() => selectedProfile && onSelect(selectedProfile)}
          >
            Continue
            <ArrowRightIcon aria-hidden />
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
