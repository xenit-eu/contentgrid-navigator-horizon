import { createFileRoute } from "@tanstack/react-router";
import {
  EntityGraphView,
  graphSearchValidator,
  preloadEntityGraph,
  searchToTrail,
  trailToSearch,
} from "@contentgrid/views/entity-graph";

/**
 * Knowledge graph of one item (spec 007): `/$entity/$itemId/~graph?trail=[…]`. Not nested under
 * the item detail route (`$itemId_`), but still under the `/$entity` profile gate. The `trail`
 * search param holds the explored path after the root as plain identifiers — never URLs.
 */
export const Route = createFileRoute("/_app/$entity/$itemId_/~graph")({
  validateSearch: graphSearchValidator,
  loader: ({ context, params }) => preloadEntityGraph(context, params.entity, params.itemId),
  component: EntityGraphPage,
});

function EntityGraphPage() {
  const { entity: entityName, itemId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <EntityGraphView
      entityName={entityName}
      itemId={itemId}
      state={{ trail: searchToTrail(search.trail) }}
      onStateChange={({ trail }) => void navigate({ search: { trail: trailToSearch(trail) } })}
    />
  );
}
