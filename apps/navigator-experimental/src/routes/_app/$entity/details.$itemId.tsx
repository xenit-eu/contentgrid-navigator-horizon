import { createFileRoute, redirect } from "@tanstack/react-router";

// Item URLs in the previous Navigator were `/{entity}/details/{itemId}`; keep old links working.
export const Route = createFileRoute("/_app/$entity/details/$itemId")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/$entity/$itemId", params });
  },
});
