import { createFileRoute } from "@tanstack/react-router";
import {
  EntityItemDetailView,
  preloadEntityItemDetail,
} from "@contentgrid/views/entity-item-detail";

export const Route = createFileRoute("/_app/$entity/$itemId")({
  loader: ({ context, params }) => preloadEntityItemDetail(context, params.entity, params.itemId),
  component: EntityItemDetailPage,
});

function EntityItemDetailPage() {
  const { entity: entityName, itemId } = Route.useParams();

  return <EntityItemDetailView entityName={entityName} itemId={itemId} />;
}
