import { describe, expect, it } from "vitest";
import { HalObject, HalSlice } from "@contentgrid/hal";
import {
  ARCHIVABLE_ITEM_URL,
  makeArchivableItem,
  makeArchivableProfile,
} from "../../test-fixtures/hal/archivable-item";
import type { EntityItemShape } from "../shapes";
import { EntityItem } from "./entity-item";
import { EntityItemVersionHistory } from "./entity-item-version-history";

const curies = [
  { href: "https://contentgrid.cloud/rels/contentgrid/{rel}", name: "cg", templated: true },
];
const HISTORY_URL = `${ARCHIVABLE_ITEM_URL}/.versions`;

describe("EntityItemVersionHistory", () => {
  const history = new EntityItemVersionHistory(
    new HalSlice({
      _embedded: {
        "cg:version": [
          {
            _links: { self: { href: `${HISTORY_URL}/2` } },
            createdAt: "2026-12-16T09:48:54.303829Z",
            label: "Metadata updated",
            revisionNumber: 2,
          },
          {
            _links: { self: { href: `${HISTORY_URL}/1` } },
            createdAt: "2026-12-15T15:51:56.225796Z",
            label: "Baseline",
            revisionNumber: 1,
          },
        ],
      },
      _links: {
        self: { href: HISTORY_URL },
        "cg:current-version": { href: `${HISTORY_URL}/2` },
        next: { href: `${HISTORY_URL}?_cursor=abc` },
        curies,
      },
      page: { size: 20, total_items_exact: 2 },
    } as never),
  );

  it("lists the versions in the server's order, each with its own self link", () => {
    expect(history.versions).toEqual([
      {
        revisionNumber: 2,
        label: "Metadata updated",
        createdAt: new Date("2026-12-16T09:48:54.303829Z"),
        href: `${HISTORY_URL}/2`,
      },
      {
        revisionNumber: 1,
        label: "Baseline",
        createdAt: new Date("2026-12-15T15:51:56.225796Z"),
        href: `${HISTORY_URL}/1`,
      },
    ]);
  });

  it("reads the current version, the next page and the total from the links and page", () => {
    expect(history.currentVersionHref).toBe(`${HISTORY_URL}/2`);
    expect(history.nextHref).toBe(`${HISTORY_URL}?_cursor=abc`);
    expect(history.totalCount).toBe(2);
  });
});

describe("EntityItem version links", () => {
  it("reads cg:version-history and cg:current-version from the current item", () => {
    const item = makeArchivableItem({
      _links: {
        self: { href: ARCHIVABLE_ITEM_URL },
        "cg:version-history": { href: HISTORY_URL },
        "cg:current-version": { href: `${HISTORY_URL}/2` },
        curies,
      },
    });
    expect(item.versionHistoryLink?.href).toBe(HISTORY_URL);
    expect(item.currentVersionLink?.href).toBe(`${HISTORY_URL}/2`);
    expect(item.isHistoricalVersion).toBe(false);
  });

  it("has no version history link for an entity that keeps no versions", () => {
    expect(makeArchivableItem().versionHistoryLink).toBeNull();
  });
});

describe("EntityItem.fromRevision", () => {
  const VERSION_URL = `${HISTORY_URL}/1`;
  const FILE_URL = `${VERSION_URL}/content/document`;

  function revisionItem(links: Record<string, unknown>, values: Record<string, unknown> = {}) {
    return EntityItem.fromRevision(
      new HalObject({
        id: "rec-1",
        title: "Draft",
        revision: { revisionNumber: 1, label: "Baseline", createdAt: "2026-12-15T15:51:56Z" },
        _links: { self: { href: VERSION_URL }, curies, ...links },
        _templates: { default: { method: "PUT", properties: [] } },
        ...values,
      } as unknown as EntityItemShape),
      makeArchivableProfile(),
    );
  }

  it("reads the revision instead of showing it as an attribute, and is read-only", () => {
    const item = revisionItem({});
    expect(item.revision).toEqual({
      revisionNumber: 1,
      label: "Baseline",
      createdAt: new Date("2026-12-15T15:51:56Z"),
    });
    expect(item.isHistoricalVersion).toBe(true);
    expect(item.findAttribute("revision")).toBeUndefined();
    expect(item.findAttribute("title")?.value).toMatchObject({ value: "Draft" });
    expect(item.isReadOnly).toBe(true);
    expect(item.canUpdate).toBe(false);
    expect(item.etag).toBeNull();
  });

  it("keeps the cg:content link to that version's own file", () => {
    const item = revisionItem({ "cg:content": [{ href: FILE_URL, name: "document" }] });
    expect(item.contentLink("document")?.href).toBe(FILE_URL);
  });

  it("has no content link for a file the version does not hold", () => {
    expect(revisionItem({}).contentLink("document")).toBeNull();
  });
});
