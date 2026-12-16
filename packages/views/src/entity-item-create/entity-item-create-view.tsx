import type { ReactNode } from "react";
import { LoadingPage, NotAvailablePage } from "@contentgrid/features/app-info-pages";
import {
  CreateEntityItemPanel,
  CreateEntityItemProfileSelector,
} from "@contentgrid/features/entity-item-create";
import type { ProfileEntity } from "@contentgrid/navigator-data";
import { EntityItemCreateBreadcrumbs } from "../breadcrumbs";
import { useProfileEntityTarget } from "../hooks/use-profile-entity-target";
import { BreadCrumbsToolBarLayout, PageLayout } from "../layout";
import { useViewNavigation } from "../navigation";
import type { ViewProps } from "../types/view";

export type EntityItemCreateViewProps = ViewProps & {
  readonly entityName: string;
};

/**
 * Whether the create page keeps its standard padding. A create form with a file field gets none:
 * its file preview runs to the page edge and the form pads its own column.
 */
function createEntityItemPadding(profileEntity: ProfileEntity | undefined): boolean {
  const createTemplate = profileEntity?.createTemplate;
  if (!createTemplate) return true;
  // Must agree with the container, which shows the preview for fields of kind "file".
  // It does: resolveHalFormsFields turns exactly the isContent properties into "file" fields.
  const hasFileField = createTemplate.userDefinedProperties.some((property) => property.isContent);
  return !hasFileField;
}

/** One entity's create form, with a breadcrumb toolbar containing an entity selector. */
export function EntityItemCreateView({ entityName, toolbar }: Readonly<EntityItemCreateViewProps>) {
  const navigation = useViewNavigation();
  const result = useProfileEntityTarget({ entityName });

  let content: ReactNode;
  if (result.status === "not-found") {
    // Normally (e.g. on /missing/~create) EntityProfileGate shows this page first
    content = (
      <NotAvailablePage
        name={entityName}
        backLabel="Back to home"
        onBack={() => navigation.openHome()}
      />
    );
  } else if (result.status === "pending") {
    content = <LoadingPage />;
  } else {
    const { profileEntity } = result;
    content = (
      // Keyed on the entity: switching entity keeps this view mounted, the form must not.
      <CreateEntityItemPanel
        key={profileEntity.name}
        profile={profileEntity}
        onCreated={(item) => navigation.openItem(profileEntity.name, item.id)}
        onCancel={() => navigation.openEntityItemCollection(profileEntity.name)}
        onRelationItemClick={(name, id) => navigation.openItem(name, id, { openInNewTab: true })}
        onRelationItemCreateNew={(name) => navigation.openCreateItem(name, { openInNewTab: true })}
        onViewLinkedItem={(linkedItem) =>
          navigation.openItem(linkedItem.profileEntity.name, linkedItem.id, { openInNewTab: true })
        }
      />
    );
  }

  const profileEntity = result.status === "success" ? result.profileEntity : undefined;
  const contentPadding = createEntityItemPadding(profileEntity);

  if (toolbar === false) {
    return <PageLayout padded={contentPadding}>{content}</PageLayout>;
  }

  return (
    <BreadCrumbsToolBarLayout
      breadcrumbs={<EntityItemCreateBreadcrumbs profileEntity={profileEntity} />}
      actions={
        <>
          {profileEntity && (
            <CreateEntityItemProfileSelector
              selectedProfile={profileEntity}
              onSelect={(next) => navigation.openCreateItem(next.name)}
            />
          )}
          {toolbar?.actions}
        </>
      }
      contentPadded={contentPadding}
    >
      {content}
    </BreadCrumbsToolBarLayout>
  );
}
