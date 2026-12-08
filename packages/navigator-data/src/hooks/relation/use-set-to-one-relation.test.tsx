/**
 * Tests for useSetToOneRelation hook.
 *
 * useSetToOneRelation (to-one PUT):
 * - set success (PUT 204 → isSuccess; data is void)
 * - If-Match carries the relation's own ETag (text/uri-list read), never the source item's;
 *   the relation resource seen by the last read wins, however old; an empty slot sends If-None-Match: *
 * - ABAC denial (missing template) throws before any fetch (verified via error message)
 * - 412 ETag mismatch → isError, handler hit exactly once (no retry)
 * - 409 blind-relation-overwrite → isError
 * - Relation read key (toOneRelation.byUrl) is invalidated on settled
 * - Source item (entityItem.byUrl) is invalidated on settled (ETag may be bumped)
 * - Target byUrlForName key and entityItemCollection keys are NOT invalidated
 * - Caller onSettled runs
 */
import type { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import { HalObject, type Link } from "@contentgrid/hal";
import type { HalObjectShape } from "@contentgrid/hal/shape";
import { type ProblemDetail, ProblemDetailError } from "@contentgrid/problem-details";
import {
  invoiceProfileBodyWithRelations,
  invoiceSetSupplierTemplate,
  sampleSupplierItem,
} from "../../../test-fixtures/hal/fixtures";
import {
  createEntityHandler,
  createProblemHandler,
  createRelationLinkHandler,
  createToOneRelationUriListHandler,
} from "../../../test-fixtures/msw/handlers";
import { server } from "../../../test-setup";
import { EntityItem } from "../../accessors/entity-item";
import type {
  EntityItemToOneRelation,
  ToOneRelationValue,
} from "../../accessors/entity-item-to-one-relation";
import ProfileEntity from "../../accessors/entity-profile";
import { queryKeys } from "../../query-keys";
import type { EntityItemShape, ProfileEntityShape } from "../../shapes";
import { BASE, PROFILE_URL, makeQueryClient, makeWrapper } from "../test-utils";
import { useEntityItemToOneRelation } from "./use-entity-item-to-one-relation";
import { useSetToOneRelation } from "./use-set-to-one-relation";

// ---------------------------------------------------------------------------
// Fixture URLs
// ---------------------------------------------------------------------------

const INVOICE_PROFILE_URL = `${BASE}/profile/invoices`;
const SUPPLIER_PROFILE_URL = `${BASE}/profile/suppliers`;
const INVOICE_ITEM_URL = `${BASE}/invoices/inv-001`;
const SUPPLIER_RELATION_URL = `${INVOICE_ITEM_URL}/supplier`;
const SUPPLIER_URL = `${BASE}/suppliers/sup-001`;
const SUPPLIER_RELATION_ETAG = '"rel-v1"';

const CG_RELATION_REL = "https://contentgrid.cloud/rels/contentgrid/relation";
const BLUEPRINT_RELATION_REL = "https://contentgrid.cloud/rels/blueprint/relation";
const BLUEPRINT_TARGET_ENTITY_REL = "https://contentgrid.cloud/rels/blueprint/target-entity";

// ---------------------------------------------------------------------------
// Profile MSW bodies
// ---------------------------------------------------------------------------

/**
 * Profile root that exposes invoice and supplier profiles.
 * Required so useProfileEntities() can discover the supplier profile link
 * and the mutation base can resolve getTargetProfile().
 */
const profileRootBody = {
  _links: {
    self: { href: PROFILE_URL },
    "cg:entity": [
      { href: INVOICE_PROFILE_URL, name: "invoice", title: "Invoice" },
      { href: SUPPLIER_PROFILE_URL, name: "supplier", title: "Supplier" },
    ],
    curies: [
      { href: "https://contentgrid.cloud/rels/contentgrid/{rel}", name: "cg", templated: true },
    ],
  },
  _templates: {},
};

/**
 * Supplier profile body.
 * The `describes` array includes the absolute profile URL as a non-templated entry
 * so ProfileEntity.describes() matches the blueprint:target-entity href.
 */
const supplierProfileBody = {
  name: "supplier",
  title: "Supplier",
  description: "",
  _embedded: {
    "blueprint:attribute": [],
    "blueprint:relation": [],
  },
  _links: {
    self: { href: SUPPLIER_PROFILE_URL, title: "Supplier" },
    describes: [
      { href: SUPPLIER_PROFILE_URL },
      { href: `${BASE}/suppliers`, name: "collection" },
      { href: `${BASE}/suppliers/{id}`, name: "item", templated: true },
    ],
    curies: [
      {
        href: "https://contentgrid.cloud/rels/blueprint/{rel}",
        name: "blueprint",
        templated: true,
      },
    ],
  },
  _templates: {},
};

/**
 * Invoice profile body with absolute blueprint:target-entity href for supplier.
 * Uses the same override pattern as use-entity-item-to-one-relation.test.tsx so
 * getTargetProfile() can resolve the supplier profile from the loaded profiles.
 */
const invoiceProfileBody = {
  ...invoiceProfileBodyWithRelations,
  _links: {
    self: { href: INVOICE_PROFILE_URL },
    describes: [
      { href: `${BASE}/invoices`, name: "collection" },
      { href: `${BASE}/invoices/{id}`, name: "item", templated: true },
    ],
    curies: [
      {
        href: "https://contentgrid.cloud/rels/blueprint/{rel}",
        name: "blueprint",
        templated: true,
      },
    ],
  },
  _embedded: {
    [BLUEPRINT_RELATION_REL]: [
      {
        name: "supplier",
        title: "Supplier",
        description: "",
        required: false,
        many_source_per_target: false,
        many_target_per_source: false,
        _links: {
          self: { href: `${INVOICE_PROFILE_URL}/relations/supplier` },
          [BLUEPRINT_TARGET_ENTITY_REL]: {
            href: SUPPLIER_PROFILE_URL,
            name: "supplier",
            title: "Supplier",
          },
        },
      },
      {
        name: "lineItems",
        title: "Line Items",
        description: "",
        required: false,
        many_source_per_target: false,
        many_target_per_source: true,
        _links: {
          self: { href: `${INVOICE_PROFILE_URL}/relations/lineItems` },
          [BLUEPRINT_TARGET_ENTITY_REL]: {
            href: `${BASE}/profile/line-items`,
            title: "Line Item",
          },
        },
      },
    ],
  },
};

// ---------------------------------------------------------------------------
// Fixture factories
// ---------------------------------------------------------------------------

function makeInvoiceProfile(): ProfileEntity {
  const hal = new HalObject<ProfileEntityShape>(
    invoiceProfileBody as unknown as HalObjectShape<ProfileEntityShape>,
  );
  return new ProfileEntity(
    { href: INVOICE_PROFILE_URL, name: "invoice", title: "Invoice" } as unknown as Link,
    hal,
  );
}

function makeEntityItemWithTemplates(
  etag: string | null = '"v1"',
  templates: Record<string, unknown> = {},
): EntityItem {
  const itemProfile = makeInvoiceProfile();
  const itemBody = {
    id: "inv-001",
    _links: {
      self: { href: INVOICE_ITEM_URL },
      [CG_RELATION_REL]: [
        { href: SUPPLIER_RELATION_URL, name: "supplier" },
        { href: `${INVOICE_ITEM_URL}/lineItems`, name: "lineItems" },
      ],
    },
    _templates: templates,
  };
  const hal = new HalObject(itemBody as unknown as HalObjectShape<EntityItemShape>);
  return new EntityItem(hal, itemProfile, etag);
}

function makeEntityItemWithSetTemplate(etag: string | null = '"v1"'): EntityItem {
  return makeEntityItemWithTemplates(etag, {
    "set-supplier": {
      ...invoiceSetSupplierTemplate,
      target: SUPPLIER_RELATION_URL,
    },
  });
}

/** Get the to-one supplier relation from an entity item */
function getSupplierRelation(entityItem: EntityItem): EntityItemToOneRelation {
  const rel = entityItem.getToOneRelation("supplier");
  if (!rel) throw new Error("supplier to-one relation not found on item");
  return rel;
}

/** Register MSW handlers for the profile root + invoice + supplier profiles. */
function setupProfileHandlers() {
  server.use(
    http.get(PROFILE_URL, () => HttpResponse.json(profileRootBody)),
    http.get(INVOICE_PROFILE_URL, () => HttpResponse.json(invoiceProfileBody)),
    http.get(SUPPLIER_PROFILE_URL, () => HttpResponse.json(supplierProfileBody)),
    createToOneRelationUriListHandler({
      url: SUPPLIER_RELATION_URL,
      targetUri: SUPPLIER_URL,
      etag: SUPPLIER_RELATION_ETAG,
    }),
  );
}

// ===========================================================================
// useSetToOneRelation — set success
// ===========================================================================

describe("useSetToOneRelation — set success", () => {
  it("returns isSuccess and data is void on set", async () => {
    setupProfileHandlers();
    server.use(createRelationLinkHandler({ url: SUPPLIER_RELATION_URL }));

    const entityItem = makeEntityItemWithSetTemplate('"v1"');
    const relation = getSupplierRelation(entityItem);

    const { result } = renderHook(() => useSetToOneRelation(relation), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate(SUPPLIER_URL);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});

// ===========================================================================
// useSetToOneRelation — If-Match header
// ===========================================================================

describe("useSetToOneRelation — preconditions", () => {
  function capturePreconditions() {
    const captured: { ifMatch?: string | null; ifNoneMatch?: string | null } = {};
    server.use(
      http.put(SUPPLIER_RELATION_URL, async ({ request }) => {
        captured.ifMatch = request.headers.get("If-Match");
        captured.ifNoneMatch = request.headers.get("If-None-Match");
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return captured;
  }

  async function setSupplier(queryClient = makeQueryClient()) {
    // Source item ETag '"v1"' must NOT be sent — it belongs to another resource.
    const relation = getSupplierRelation(makeEntityItemWithSetTemplate('"v1"'));
    const { result } = renderHook(() => useSetToOneRelation(relation), {
      wrapper: makeWrapper(queryClient),
    });
    await act(async () => {
      result.current.mutate(SUPPLIER_URL);
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  }

  it("sends If-Match verbatim with the relation's own ETag", async () => {
    setupProfileHandlers();
    const captured = capturePreconditions();

    await setSupplier();

    expect(captured).toEqual({ ifMatch: SUPPLIER_RELATION_ETAG, ifNoneMatch: null });
  });

  /** Puts what useEntityItemToOneRelation's read showed into the cache: linked, ETag "rel-v0". */
  function seedRead(queryClient: QueryClient) {
    const relation = getSupplierRelation(makeEntityItemWithSetTemplate('"v1"'));
    queryClient.setQueryData<ToOneRelationValue>(
      queryKeys.toOneRelation.byUrl(relation.name, relation.link.href),
      { resource: { targetUri: SUPPLIER_URL, etag: '"rel-v0"' }, target: null },
    );
  }

  it("is conditional on the relation resource the last read saw, not a newer one", async () => {
    setupProfileHandlers(); // the server has moved on to "rel-v1"
    const captured = capturePreconditions();
    const queryClient = makeQueryClient();
    seedRead(queryClient);

    await setSupplier(queryClient);

    expect(captured.ifMatch).toBe('"rel-v0"');
  });

  it("stays conditional on what the read showed long after its stale time and default gcTime", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      setupProfileHandlers(); // the read sees "rel-v1"
      server.use(
        createEntityHandler({
          url: SUPPLIER_URL,
          body: { ...sampleSupplierItem, _links: { self: { href: SUPPLIER_URL } } },
        }),
      );
      const captured = capturePreconditions();
      const relation = getSupplierRelation(makeEntityItemWithSetTemplate('"v1"'));
      const { result } = renderHook(
        () => ({ read: useEntityItemToOneRelation(relation), set: useSetToOneRelation(relation) }),
        { wrapper: makeWrapper() },
      );
      await waitFor(() => expect(result.current.read.data?.target).toBeInstanceOf(EntityItem));
      expect(result.current.read.data?.resource.etag).toBe(SUPPLIER_RELATION_ETAG);

      // Someone else changes the relation; the page stays open well past the read's 30s stale time
      // and the 5 min default gcTime, with nothing refetching the read.
      server.use(
        createToOneRelationUriListHandler({
          url: SUPPLIER_RELATION_URL,
          targetUri: SUPPLIER_URL,
          etag: '"rel-v2"',
        }),
      );
      await act(() => vi.advanceTimersByTimeAsync(10 * 60 * 1000));

      await act(async () => {
        result.current.set.mutate(SUPPLIER_URL);
      });
      await waitFor(() => expect(result.current.set.isSuccess).toBe(true));

      expect(captured.ifMatch).toBe(SUPPLIER_RELATION_ETAG);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends If-None-Match: * when the slot is empty", async () => {
    setupProfileHandlers();
    server.use(createToOneRelationUriListHandler({ url: SUPPLIER_RELATION_URL, targetUri: null }));
    const captured = capturePreconditions();

    await setSupplier();

    expect(captured).toEqual({ ifMatch: null, ifNoneMatch: "*" });
  });

  it("sends no precondition for a linked relation without an ETag", async () => {
    setupProfileHandlers();
    server.use(
      createToOneRelationUriListHandler({ url: SUPPLIER_RELATION_URL, targetUri: SUPPLIER_URL }),
    );
    const captured = capturePreconditions();

    await setSupplier();

    expect(captured).toEqual({ ifMatch: null, ifNoneMatch: null });
  });
});

// ===========================================================================
// useSetToOneRelation — ABAC denial (missing template)
// ===========================================================================

describe("useSetToOneRelation — ABAC denial (missing template)", () => {
  it("is error when set template is missing; error says template absent (no network call)", async () => {
    setupProfileHandlers();
    let networkCallHappened = false;
    server.use(
      http.put(SUPPLIER_RELATION_URL, () => {
        networkCallHappened = true;
        return new HttpResponse(null, { status: 500 });
      }),
    );

    // No set-supplier template — template absent = ABAC deny
    const entityItem = makeEntityItemWithTemplates('"v1"', {});
    const relation = getSupplierRelation(entityItem);

    const { result } = renderHook(() => useSetToOneRelation(relation), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate(SUPPLIER_URL);
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toContain("template absent");
    expect(networkCallHappened).toBe(false);
  });
});

// ===========================================================================
// useSetToOneRelation — 412 ETag mismatch (no retry)
// ===========================================================================

describe("useSetToOneRelation — 412 ETag mismatch (no retry)", () => {
  it("surfaces 412 as ProblemDetailError and PUT handler is hit exactly once", async () => {
    setupProfileHandlers();
    let putCallCount = 0;

    server.use(
      http.put(SUPPLIER_RELATION_URL, () => {
        putCallCount++;
        return HttpResponse.json(
          {
            status: 412,
            title: "Precondition Failed",
            type: "https://contentgrid.cloud/problems/unsatisfied-version",
          },
          { status: 412, headers: { "Content-Type": "application/problem+json" } },
        );
      }),
    );

    const entityItem = makeEntityItemWithSetTemplate('"v1"');
    const relation = getSupplierRelation(entityItem);

    const { result } = renderHook(() => useSetToOneRelation(relation), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate(SUPPLIER_URL);
    });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error).toBeInstanceOf(ProblemDetailError);
    expect((result.current.error as ProblemDetailError<ProblemDetail>).problemDetail.status).toBe(
      412,
    );
    expect(putCallCount).toBe(1);
  });
});

// ===========================================================================
// useSetToOneRelation — 409 blind-relation-overwrite
// ===========================================================================

describe("useSetToOneRelation — 409 blind-relation-overwrite", () => {
  it("surfaces 409 as ProblemDetailError with blind-relation-overwrite type", async () => {
    setupProfileHandlers();
    server.use(
      createProblemHandler({
        method: "put",
        url: SUPPLIER_RELATION_URL,
        status: 409,
        type: "https://contentgrid.cloud/problems/integrity/blind-relation-overwrite",
        title: "Cannot overwrite existing relation without unlinking first",
      }),
    );

    const entityItem = makeEntityItemWithSetTemplate('"v1"');
    const relation = getSupplierRelation(entityItem);

    const { result } = renderHook(() => useSetToOneRelation(relation), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      result.current.mutate(SUPPLIER_URL);
    });

    await waitFor(() => expect(result.current.isError).toBe(true));

    const err = result.current.error as ProblemDetailError<ProblemDetail>;
    expect(err).toBeInstanceOf(ProblemDetailError);
    expect(err.problemDetail.type).toContain("blind-relation-overwrite");
  });
});

// ===========================================================================
// useSetToOneRelation — cache invalidation behaviour
// ===========================================================================

describe("useSetToOneRelation — cache invalidation", () => {
  it("invalidates the toOneRelation read key on settled", async () => {
    setupProfileHandlers();
    server.use(createRelationLinkHandler({ url: SUPPLIER_RELATION_URL }));

    const queryClient = makeQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const entityItem = makeEntityItemWithSetTemplate('"v1"');
    const relation = getSupplierRelation(entityItem);

    const { result } = renderHook(() => useSetToOneRelation(relation), {
      wrapper: makeWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate(SUPPLIER_URL);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    // The key uses the relation name ("supplier") + relation.link.href
    const readKey = queryKeys.toOneRelation.byUrl("supplier", SUPPLIER_RELATION_URL);
    const calledWithReadKey = invalidateSpy.mock.calls.some((call) =>
      expect.objectContaining({ queryKey: readKey }).asymmetricMatch(call[0]),
    );
    expect(calledWithReadKey).toBe(true);
  });

  it("invalidates the source item (entityItem.byUrl) on settled", async () => {
    setupProfileHandlers();
    server.use(createRelationLinkHandler({ url: SUPPLIER_RELATION_URL }));

    const queryClient = makeQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const entityItem = makeEntityItemWithSetTemplate('"v1"');
    const relation = getSupplierRelation(entityItem);

    const { result } = renderHook(() => useSetToOneRelation(relation), {
      wrapper: makeWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate(SUPPLIER_URL);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    // Source item invalidated — relation op is gated on the source ETag and may bump it
    const sourceItemKey = queryKeys.entityItem.byUrl(
      relation.source.profileEntity,
      relation.source.selfLink.href,
    );
    const calledWithSourceKey = invalidateSpy.mock.calls.some((call) =>
      expect.objectContaining({ queryKey: sourceItemKey }).asymmetricMatch(call[0]),
    );
    expect(calledWithSourceKey).toBe(true);

    // Target byUrlForName key is NOT invalidated (over-invalidation we deliberately avoid)
    const targetEntityItemInvalidations = invalidateSpy.mock.calls.filter((call) => {
      const queryKey = (call[0] as { queryKey: unknown[] }).queryKey;
      return Array.isArray(queryKey) && queryKey[0] === "EntityItem" && queryKey[1] === "supplier";
    });
    expect(targetEntityItemInvalidations).toHaveLength(0);

    // entityItemCollection keys are NOT invalidated
    const collectionInvalidations = invalidateSpy.mock.calls.filter((call) => {
      const queryKey = (call[0] as { queryKey: unknown[] }).queryKey;
      return Array.isArray(queryKey) && queryKey[0] === "EntitySearch";
    });
    expect(collectionInvalidations).toHaveLength(0);
  });
});

// ===========================================================================
// useSetToOneRelation — caller onSettled
// ===========================================================================

describe("useSetToOneRelation — caller onSettled", () => {
  it("calls caller onSettled after mutation settles", async () => {
    setupProfileHandlers();
    server.use(createRelationLinkHandler({ url: SUPPLIER_RELATION_URL }));

    const callerOnSettled = vi.fn();

    const entityItem = makeEntityItemWithSetTemplate('"v1"');
    const relation = getSupplierRelation(entityItem);

    const { result } = renderHook(
      () =>
        useSetToOneRelation(relation, {
          mutationOptions: { onSettled: callerOnSettled },
        }),
      { wrapper: makeWrapper() },
    );

    await act(async () => {
      result.current.mutate(SUPPLIER_URL);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(callerOnSettled).toHaveBeenCalledOnce();
  });
});
