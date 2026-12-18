import type { ReactNode } from "react";
import { LoadingPage, NotAvailablePage } from "@contentgrid/features/app-info-pages";
import {
  CreateEntityItemPanel,
  createFormHasFileField,
} from "@contentgrid/features/entity-item-create";
import { EntityItemCreateBreadcrumbs } from "../breadcrumbs";
import { useProfileEntityTarget } from "../hooks/use-profile-entity-target";
import { BreadCrumbsToolBarLayout, PageLayout } from "../layout";
import { useViewNavigation } from "../navigation";
import type { ViewProps } from "../types/view";

export type EntityItemCreateViewProps = ViewProps & {
  readonly entityName: string;
};

/**
 * One entity's create form under a breadcrumb toolbar. The form's header has a "Type" dropdown
 * that opens another entity's create form.
 */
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
      <CreateEntityItemPanel
        profile={profileEntity}
        onProfileChange={(next) => navigation.openCreateItem(next.name)}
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
  // A create form with a file field gets no page padding: its file preview runs to the page edge.
  const contentPadding = !createFormHasFileField(profileEntity);

  if (toolbar === false) {
    return <PageLayout padded={contentPadding}>{content}</PageLayout>;
  }

  return (
    <BreadCrumbsToolBarLayout
      breadcrumbs={<EntityItemCreateBreadcrumbs profileEntity={profileEntity} />}
      actions={toolbar?.actions}
      contentPadded={contentPadding}
    >
      {content}
    </BreadCrumbsToolBarLayout>
  );
}
