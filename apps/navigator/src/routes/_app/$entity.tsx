import { Outlet, createFileRoute } from "@tanstack/react-router";
import { useViewNavigation } from "@contentgrid/views";
import {
  EntityProfileGate,
  ensureEntityProfileLoaded,
} from "@contentgrid/views/entity-profile-gate";

export const Route = createFileRoute("/_app/$entity")({
  beforeLoad: ({ context, params }) => ensureEntityProfileLoaded(context, params.entity),
  component: EntityGateRoute,
});

function EntityGateRoute() {
  const { entity } = Route.useParams();
  const navigation = useViewNavigation();

  return (
    <EntityProfileGate
      entityName={entity}
      backLabel="Back to home"
      onBack={() => navigation.openHome()}
    >
      <Outlet />
    </EntityProfileGate>
  );
}
