import type { ReactNode } from "react";
import { CheckCircleIcon, XCircleIcon } from "@phosphor-icons/react";
import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
  type EntityItemToManyRelation,
  type EntityItemToOneRelation,
  ProfileAttributeType,
  toProblemDisplayModel,
  useEntityItemToManyRelation,
  useEntityItemToOneRelation,
  useLoadedProfileEntities,
} from "@contentgrid/navigator-data";
import { Skeleton, StatusPill, formatCount } from "@contentgrid/ui";
import { AttributeValueRenderer } from "../entity-item/attributes/renderers/attribute-value-renderer";
import { BooleanAttributeRenderer } from "../entity-item/attributes/renderers/boolean-attribute-renderer";
import { formatAbsoluteDate } from "../entity-item/attributes/renderers/format-date-value";
import { formatRelativeOrAbsoluteDate } from "../entity-item/attributes/renderers/format-relative-date";
import { useEntityItemHeading } from "../entity-item/variations/item-reference/use-entity-item-heading";
import { ProblemAlert } from "../problem-details";

/** How many linked items a to-many relation shows before "and N more". */
const SHOWN_RELATION_ITEMS = 2;

/** The design's dim text; dark mode has no dim of its own and uses the muted colour. */
const DIM = "text-(--text-dim) dark:text-muted-foreground";
const RELATION_ROW = "flex items-center gap-2.5 border-t px-3 py-2 text-[13px]";

function isBooleanWithValue(attr: EntityItemAttribute): boolean {
  return (
    attr.value.kind === AttributeKind.PLAIN &&
    attr.profileAttribute?.type === ProfileAttributeType.boolean &&
    attr.value.value !== null
  );
}

/**
 * The preview pane's Details: the item's true/false attributes as pills at the top, every attribute
 * (pilled ones included, so each item of an entity type has the same rows) as a label/value list,
 * one line of history and a framed box per relation. Read-only, and used only by the pane; the
 * item page has its own sections.
 */
export function EntityItemPreviewDetails({ item }: Readonly<{ item: EntityItem }>) {
  const profile = item.profileEntity;
  const attributes = item.userDefinedAttributes
    .filter((attr) => attr.value.kind !== AttributeKind.NESTED)
    .map((attr) => ({
      attr,
      label: profile.attributes.find((a) => a.name === attr.value.name)?.title ?? attr.value.name,
    }));
  const pills = attributes.filter(({ attr }) => isBooleanWithValue(attr));
  const history = historyLine(item);
  const hasRelations = item.toOneRelations.length > 0 || item.toManyRelations.length > 0;

  return (
    <div className="flex flex-col gap-3 px-3.5 pt-1 pb-3.5">
      {pills.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-2">
          {pills.map(({ attr, label }) => {
            const value = attr.value.kind === AttributeKind.PLAIN && attr.value.value === true;
            return (
              <span key={attr.value.name} className="inline-flex">
                {/* Colours follow design board 21: true is green, false is red. The icons stay so
                    true and false aren't told apart by colour alone. */}
                <StatusPill
                  status={value ? "success" : "danger"}
                  icon={
                    value ? (
                      <CheckCircleIcon size={14} aria-hidden />
                    ) : (
                      <XCircleIcon size={14} aria-hidden />
                    )
                  }
                  label={label}
                  className="h-[22px] px-[9px] py-0"
                />
                {/* The pill's icon is hidden from screen readers; this tells true from false. */}
                <span className="sr-only">{value ? ": yes" : ": no"}</span>
              </span>
            );
          })}
        </div>
      )}
      {attributes.length > 0 && (
        <dl className="m-0 grid grid-cols-[110px_minmax(0,1fr)] gap-x-4 text-[13.5px] [&>:nth-last-child(-n+2)]:border-b-0">
          {attributes.map(({ attr, label }) => (
            <AttributeRow key={attr.value.name} attr={attr} label={label} />
          ))}
        </dl>
      )}
      {history && <p className="text-muted-foreground m-0 text-[12.5px]">{history}</p>}
      {hasRelations && (
        <>
          <b className="text-[13.5px]">Relations</b>
          {item.toOneRelations.map((relation) => (
            <ToOneRelationBox key={relation.name} relation={relation} />
          ))}
          {item.toManyRelations.map((relation) => (
            <ToManyRelationBox key={relation.name} relation={relation} />
          ))}
        </>
      )}
    </div>
  );
}

function AttributeRow({ attr, label }: Readonly<{ attr: EntityItemAttribute; label: string }>) {
  const cell = "m-0 border-b py-2.5";
  return (
    <>
      <dt className={`${cell} ${DIM}`}>{label}</dt>
      <dd className={`${cell} [overflow-wrap:anywhere]`}>
        <AttributeRowValue attr={attr} label={label} />
      </dd>
    </>
  );
}

function AttributeRowValue({
  attr,
  label,
}: Readonly<{ attr: EntityItemAttribute; label: string }>) {
  if (attr.value.kind === AttributeKind.PLAIN) {
    const { value } = attr.value;
    const type = attr.profileAttribute?.type;
    if (type === ProfileAttributeType.boolean) {
      return (
        <BooleanAttributeRenderer
          value={typeof value === "boolean" ? value : null}
          label={label}
          variant="collection-table"
        />
      );
    }
    if (type === ProfileAttributeType.stringSet && Array.isArray(value) && value.length > 0) {
      return (
        <span className="flex flex-wrap gap-1.5">
          {(value as readonly string[]).map((tag) => (
            <span
              key={tag}
              className="bg-muted inline-flex h-6 items-center rounded-md border px-2 text-[12.5px] font-semibold"
            >
              {tag}
            </span>
          ))}
        </span>
      );
    }
  }
  return <AttributeValueRenderer attr={attr} variant="attribute-table" wrap />;
}

/** "Created 15 May 2026 by Ada · Last modified 2 days ago by Sam"; parts without a value are left out. */
function historyLine(item: EntityItem): string | undefined {
  const created = historyPart(
    "Created",
    item.createdDate,
    (date) => formatAbsoluteDate(date, ProfileAttributeType.date),
    item.createdBy,
  );
  const modified = historyPart(
    "Last modified",
    item.modifiedDate,
    formatRelativeOrAbsoluteDate,
    item.modifiedBy,
  );
  const parts = [created, modified].filter((part) => part !== undefined);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

function historyPart(
  prefix: string,
  dateAttr: EntityItemAttribute | undefined,
  format: (date: Date) => string,
  userAttr: EntityItemAttribute | undefined,
): string | undefined {
  const raw = dateAttr?.value.kind === AttributeKind.PLAIN ? dateAttr.value.value : null;
  const date = typeof raw === "string" ? new Date(raw) : undefined;
  const when = date && !Number.isNaN(date.getTime()) ? format(date) : undefined;
  const user = userAttr?.value.kind === AttributeKind.PLAIN ? userAttr.value.value : null;
  const by = typeof user === "string" && user !== "" ? user : undefined;
  if (when === undefined && by === undefined) return undefined;
  return [prefix, when, by && `by ${by}`].filter(Boolean).join(" ");
}

function RelationBox({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="bg-background rounded-[10px] border">{children}</div>;
}

function RelationHeader({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex items-center gap-2.5 px-3 py-2.5 text-[13.5px] font-semibold">
      {children}
    </div>
  );
}

function RelationNote({ children }: Readonly<{ children: ReactNode }>) {
  return <div className={`${RELATION_ROW} text-muted-foreground`}>{children}</div>;
}

function ToOneRelationBox({ relation }: Readonly<{ relation: EntityItemToOneRelation }>) {
  const linked = useEntityItemToOneRelation(relation);
  const isLinked = linked.isSuccess && linked.data.resource.targetUri !== null;
  const target = linked.isSuccess ? linked.data.target : null;
  const title = relation.profileRelation.title ?? relation.name;
  return (
    <RelationBox>
      <RelationHeader>
        {title}
        <small className="text-muted-foreground text-[0.83em] font-normal">one item</small>
        <span className="flex-1" />
        {target !== null && <LinkedItemTitle item={target} className="font-normal" />}
      </RelationHeader>
      {linked.isPending && (
        <div className={RELATION_ROW}>
          <Skeleton className="h-4 w-1/2" />
        </div>
      )}
      {linked.isError && (
        <div className="border-t p-2">
          <ProblemAlert model={toProblemDisplayModel(linked.error)} />
        </div>
      )}
      {linked.isSuccess && !isLinked && <RelationNote>No item linked</RelationNote>}
      {isLinked && target === null && <RelationNote>Linked item is not accessible</RelationNote>}
    </RelationBox>
  );
}

function LinkedItemTitle({ item, className }: Readonly<{ item: EntityItem; className?: string }>) {
  const { title } = useEntityItemHeading(item);
  return <span className={`min-w-0 truncate ${className ?? ""}`}>{title}</span>;
}

function ToManyRelationBox({ relation }: Readonly<{ relation: EntityItemToManyRelation }>) {
  const collection = useEntityItemToManyRelation(relation);
  const { profiles } = useLoadedProfileEntities();
  const title = relation.profileRelation.title ?? relation.name;
  const page = collection.isSuccess ? collection.data : undefined;
  const total =
    page?.totalItems ?? (page ? { count: page.items.length, isEstimated: false } : undefined);
  const shown = page?.items.slice(0, SHOWN_RELATION_ITEMS) ?? [];
  const remaining = total ? total.count - shown.length : 0;
  const targetProfile = relation.profileRelation.getTargetProfile(profiles);

  return (
    <RelationBox>
      <RelationHeader>
        {total && (
          <span
            className={`bg-muted inline-flex h-5 min-w-[22px] items-center justify-center rounded-full border px-[7px] text-[11.5px] font-bold ${total.count === 0 ? "text-muted-foreground" : DIM}`}
          >
            {formatCount(total)}
          </span>
        )}
        {title}
      </RelationHeader>
      {collection.isPending && (
        <div className={RELATION_ROW}>
          <Skeleton className="h-4 w-1/2" />
        </div>
      )}
      {collection.isError && (
        <div className="border-t p-2">
          <ProblemAlert model={toProblemDisplayModel(collection.error)} />
        </div>
      )}
      {page?.isEmpty && <RelationNote>No items linked</RelationNote>}
      {page && !page.isEmpty && !targetProfile && (
        <RelationNote>
          The linked {title.toLowerCase()} can't be shown: their entity isn't available.
        </RelationNote>
      )}
      {page && !page.isEmpty && targetProfile && (
        <>
          {shown.map((linked) => (
            <LinkedItemRow key={linked.id} item={linked} />
          ))}
          {remaining > 0 && (
            <RelationNote>
              and{" "}
              {formatCount(
                { count: remaining, isEstimated: total?.isEstimated ?? false },
                { estimate: "word" },
              )}{" "}
              more
            </RelationNote>
          )}
        </>
      )}
    </RelationBox>
  );
}

function LinkedItemRow({ item }: Readonly<{ item: EntityItem }>) {
  const { title, subtitle } = useEntityItemHeading(item);
  return (
    <div className={RELATION_ROW}>
      <span className="min-w-0">
        <b className="block truncate">{title}</b>
        {subtitle !== undefined && (
          <small className="text-muted-foreground block truncate text-xs">{subtitle}</small>
        )}
      </span>
    </div>
  );
}
