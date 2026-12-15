# packages/features/src/entity-item — CLAUDE.md

Feature: `entity-item` · `x-stability: "stable"` — mounted by both apps through
`@contentgrid/views/entity-item-detail`.

Renders one already-loaded entity item: its attributes, relations and (when it has them) content.
The view above owns the item query and passes the loaded item plus its `refetch`. No component here
draws a toolbar or page chrome (see "Page layout" in `packages/features/CLAUDE.md`).

## Layout

```
use-entity-item-context.ts   item context hook (item, refetch, edit mode, section state)
use-entity-item-section-props.ts  EntityItemSections props for a variation
entity-item-skeleton.tsx     the loading state of the item page
entity-item-sections.tsx     attributes, relations and the audit trail ("History") as collapsible sections
content-attribute-metadata.ts  a content attribute's stored-file metadata, read off the item
attributes/                  attribute list, editable attributes, value renderers
relations/                   to-one / to-many relation sections, relation picker, relation summary
edit/                        edit button, update form
variations/
  entity-item-variation-props.ts   props every variation takes
  entity-item-auto-variation.tsx   picks and renders a variation
  attribute-focus/   EntityItemAttributeFocus — header, then each section in a box of its own
  content-focus/     EntityItemContentFocus — content preview + sections side panel
  side-by-side/      EntityItemSideBySide — attributes + resizable column of relation boxes
  item-card/         EntityItemHeader — the header attribute-focus and side-by-side share
  attribute-summary/ EntityItemAttributeSummary — compact label/value grid (relation cards)
  item-reference/    EntityItemReference — icon, title, subtitle row; useEntityItemHeading, the
                     icon/title/subtitle hook it shares with the collection title cell
components/                  entity-item-details-body.tsx — the sections without a relation summary, the knowledge-graph details panel
```

## Variations

`EntityItemAutoVariation` is what the view mounts. It takes `entityItem`, an optional
`variation` (`"auto"` by default) and everything in `EntityItemVariationProps` except `item`. For
`"auto"` the entity's `itemLayout` display preference (`~configuration/$entity`) picks the
variation:

- `"content"` → `content-focus` (only an option, and the default, for an entity with content
  attributes; FR-001)
- `"stacked"` → `attribute-focus`: the header, the relation summary, then Attributes, each relation
  and the audit trail as sections that each sit in a box of their own, 18px apart
  (`relationVariant="box"`; the default without content attributes)
- `"columns"` → `side-by-side`: the header, then the attributes (under a plain "Attributes"
  heading, in a box without a collapsible header) and the audit trail on the left, and the
  relations (under a plain "Relations" heading, one box each) on the right, split by a draggable
  handle (`ResizableSplitLayout`; `relationVariant="compact"`). In a container narrower than 900px
  (`STACK_BELOW`) the relations move under the attributes, the panes stacking without a handle
  (`resizableStacked={false}`). Side by side, each pane scrolls on its own
  and the relations adapt to their pane's width; no relation summary

`EntityItemHeader` (`variations/item-card/`) is the header of every variation: the entity's singular
name as an eyebrow, its icon tile and the item's title as the page's h1, and one pill per true/false
attribute (`ItemFlagPills`). Content focus draws it at the top of its details panel with
`size="panel"` (26px tile, 19px title).

The attribute list (`EntityItemAttributes`) is a `dl`: a label column (120–200px; 130px in the
content-focus panel, `panel`) and a value column, 16px apart, rows divided by a line, the last
without one. It renders values through `AttributeValueRenderer`'s `"item-list"` variant: a True /
False / Not set pill for each true/false attribute (the same pills as the collection page's
column), and for a file the 24px file tile, "name · size" (`formatFileSize`, "412 KB") and a
Download button (`ItemContentValue`: `useDownloadContent`, a GET on the attribute's content link,
saved with `saveBlobAsFile`; like the content preview's Download it shows nothing when the request
fails). In the content-focus panel a file is plain "name · size" text: the preview beside it has the
file and its own Download. The `"attribute-table"` variant belongs to the collection preview pane's
details, not to the item page.

`EntityItemSkeleton` (`entity-item-skeleton.tsx`) is what `EntityItemDetailView` shows while the item
loads, in place of a spinner: skeleton bars for the eyebrow and the title and a box of four
label/value rows. Like `LoadingPage` it is a busy `status` with hidden "Loading…" text.

The audit trail is the section titled "History" (the code keeps the names `audit`,
`EntityItemAuditTrail`): two plain lines in the normal text colour, "Created 12 Mar 2019 by Sam
Peeters" and "Last modified 3 days ago by Agent LLM" (`attributes/audit-history.tsx`). A date within
the last 30 days is relative, with the full date in a tooltip (`title`), an older one is written out
as "12 Mar 2019"; a line shows whichever of its date and user exists and is left out when neither
does. The content-focus panel's History header says "Modified 2 days ago" at the right while the
section is closed.

In the content-focus panel (the default `relationVariant="row"`) the sections run the full width with
an 18px side inset, and a to-many relation draws each linked item as a card (`RelationItemCard`): its title,
then up to three key values from the target entity's visible columns (id, the title attribute and
empty values skipped; the first plain, the rest muted; a true/false value as a "Title: True" pill),
with "<shown> of <total>" and Load more under them while there is more to reveal. Other narrow panes
keep the plain list of references.

Section defaults: both of those variations pass `openRelationsWithItems`, so a to-many relation
starts open when it holds at least one item and closed when it is empty or its count is not known
yet (`RelationToManySection`'s `openWhenItems`, fed by the count its own query already fetches);
to-one relations, Attributes and the audit trail start open. A section the user toggled keeps the
user's choice (`isDefault` from `sections.openProps`). Content focus keeps to-many relations closed.

`resolveEntityItemVariation()` tells you which variation renders. `useEntityItemDetailPadding()`
(or `entityItemDetailPadding()` given the `itemLayout`) gives the view the matching page padding
(content focus runs edge to edge).

Every variation takes `EntityItemVariationProps`:

- `item` — the loaded item (its profile is `item.profileEntity`)
- `refetch` — reloads the item (optional)
- `onRelationItemClick`, `onRelationItemCreateNew` and the relation problem handlers
- `actions` — extra nodes drawn next to the edit button
- `allowEdit` — `false` shows the item read-only (default `true`): the variation renders
  `item.toReadOnly()`, so no edit, delete, upload or relation change is offered
- `onDeleted` — draw an icon-only Delete next to Edit (hidden while editing); the caller decides
  where to go after a delete. The view passes it only when it has no toolbar to put Delete in.
- `onEditingChange` — hears edit mode open and close, so the view can hide its toolbar Delete
  while the edit form is open
- `editHandleRef` — a ref to an `EntityItemEditHandle` (`startEdit()`, `cancelEdit()`): the view
  drives edit mode from its own toolbar buttons, and the Attributes header then draws no Edit or
  Cancel edit button. `cancelEdit` goes through the form's own Cancel, so unsaved changes are still
  confirmed. The view gates Edit with `isEditableEntityItem(item)`. Without the ref (toolbar
  hidden) the Attributes header keeps its own Edit button; side by side, where the attributes have
  no header, it sits next to the "Attributes" heading.

### Adding a variation

1. Create `variations/<name>/entity-item-<name>.tsx` exporting `EntityItem<Name>`, typed
   `Readonly<EntityItemVariationProps>`. Root `h-full min-h-0`, no outer padding.
2. Call `useEntityItemSectionProps(props)` and show its `item` everywhere — the read-only copy
   when `allowEdit` is false — so every action follows the item's templates and links; never
   gate an action on `allowEdit` itself. Render `actions` in the item's header. When `onDeleted`
   is passed, render `DeleteEntityItemButton` after them, hidden while editing.
3. Register it in `ENTITY_ITEM_VARIATIONS` in `entity-item-auto-variation.tsx` (the
   `satisfies` check fails if its props don't match). Update `resolveEntityItemVariation` if
   `"auto"` should pick it.
4. Export it from `index.ts` if apps or views need it directly.

## Item context

`useEntityItemContext(item, refetch)` (`use-entity-item-context.ts`) is what a variation calls for
the shown item. It returns:

- `item`, `refetch` — passed through
- `shownItem` — while editing, the version the edit form was opened on; `item` otherwise. Pass this
  to `EditableEntityItemAttributes`
- `isEditing`, `setIsEditing` — edit mode; it ends when the item changes and stays closed when the
  page comes back to it
- `refresh` — refetches and moves the edit form onto the latest version (the form's "Reload
  latest" after a 412)
- `sections` — open/closed state of the collapsible sections; pass it to `EntityItemSections` as
  `state`, and use its `revealRelation` to expand and scroll to a relation (the relation summary)
  — toggles last while the page stays on the item; on another item every section is back at its
  default (`defaultSectionOpen` in `entity-item-sections.tsx`); `openProps` also returns `isDefault`, true until the user toggles the section
- `pendingContent`, `setPendingContent` — the file changes made in the edit form and not saved yet,
  per content attribute (`ContentChange`): a new `file` to store, or `file: null` to remove the
  stored one. Save sends them after the other fields are saved, each picked file with the name and
  media type in its filename and mimetype fields.
  - Why here and not in the form: the content preview next to the form needs them too. It shows a
    picked file before it is uploaded, and a drop zone when there is no file (removed, or none
    stored); a file dropped there is added to the same list (`withContentChange`).
  - When the list is emptied: on opening or closing the edit form (saved or cancelled), and on
    moving to another item. `refresh` (after a 412) keeps it, so the user can save again without
    picking the files again.
- `contentFailures`, `setContentFailures` — the message of each file change the last Save could not
  apply, by attribute name; the form shows it on that attribute's card (`FileRenderer`'s `error`).
  - Why here and not in the form: the form remounts when the refresh after a failure lands (new
    ETag), and the failure has to outlive that.
  - When an entry goes: when the user changes that attribute's file again (`setPendingContent`
    drops the failures of the attributes it changes, whether the change comes from the form or the
    content preview's drop zone), when a new Save starts (the form clears them, then sets the new
    Save's), on opening or closing the form and on moving to another item. `refresh` keeps them.
- `isSaving`, `setIsSaving` — whether the edit form is saving; the form reports it through
  `onSavingChange`. While it is true the file fields and the content preview's drop zone take no
  file, and the form's Cancel does nothing. Cleared together with `pendingContent`.

While editing, a background refetch does not change `shownItem`, so the user's input stays and a
save of a stale version is refused (412). `noRefetch` is the default when the caller can't reload.

## Rules

- Imports: `@contentgrid/ui`, `@contentgrid/navigator-data`, `../../hal-forms`,
  `../../problem-details`, `../../unsaved-changes-guard`, `../../layout` (`RightSidePanelLayout`),
  `../../entity-item-delete` (`DeleteEntityItemButton`).
  Never a Layer-1 `@contentgrid/*` package.
- Variations receive the loaded item and callbacks only — no toolbar, breadcrumb or link render
  props, and no navigation of their own (ADR-018).
- `entity-item-create` previews a picked file with `FilePreview`, `ContentPreviewFrame` and
  `ContentAttributeOptionSelector`, imported from this feature's `index.ts` — never from
  `variations/content-focus/` directly. `entity-item-collection`'s preview pane likewise imports
  what it shows (`ContentPreviewPanel`, `EntityItemSections` with
  `useEntityItemSectionProps({ allowEdit: false })`, so the item shows read-only) only through
  `index.ts`.
- `variations/content-focus/util/` stays pure: no `useQuery`, no JSX, no `@contentgrid/ui`.

## Content focus deployment requirements

Carried by any app that mounts the content-focus variation (spec `002-pdf-viewer`):

- **CSP** — `worker-src blob:` (PDFium worker), `img-src blob:` and `media-src blob:` (stored
  images/videos), and `connect-src` including the rendition service origin when `renditionUriTemplate` is
  set.
- **No CDN** — the PDFium WASM binary is self-hosted (`util/pdfium-wasm-url.ts`).
- **Rendition service CORS** — allow the Navigator origin, accept the content download
  `Authorization` header, and expose the `Location` response header (the `202`'s job URL).
- **Liaison delivers `v1.renditionUriTemplate`** in `config.js`; without it renditions are silently
  unavailable (`useContentPreview` → `{ kind: "unavailable" }`).
- **Not settled until ACC-2960 closes** — the rendition response contract (`202` + `Location` →
  poll → `200`/`invalid-conversion`/error) and the CORS requirements above are assumptions pending
  platform confirmation.
