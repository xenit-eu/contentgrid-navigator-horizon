import {
  type EntityItem,
  type EntityItemToManyRelation,
  type EntityItemToOneRelation,
  useEntityItemToManyRelation,
  useEntityItemToOneRelation,
} from "@contentgrid/navigator-data";
import { Skeleton } from "@contentgrid/ui";

interface EntityItemRelationSummaryProps {
  readonly item: EntityItem;
  /** Fired with the relation's name when its entry is clicked. */
  readonly onRelationClick?: (relationName: string) => void;
  readonly className?: string;
}

/**
 * The "Jump to" row under the item's header: one chip per relation, with its title and how many
 * items it links; clicking one reveals that relation (a chip is inactive while its count loads). Counts come from the same queries the
 * relation sections use, so they share the cache.
 */
export function EntityItemRelationSummary({
  item,
  onRelationClick,
  className,
}: Readonly<EntityItemRelationSummaryProps>) {
  if (item.toOneRelations.length === 0 && item.toManyRelations.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[13px] text-muted-foreground">Jump to</span>
      <ul
        aria-label="Relation summary"
        className={["flex flex-wrap items-center gap-2", className].filter(Boolean).join(" ")}
      >
        {item.toOneRelations.map((relation) => (
          <li key={relation.name}>
            <ToOneRelationSummaryEntry relation={relation} onClick={onRelationClick} />
          </li>
        ))}
        {item.toManyRelations.map((relation) => (
          <li key={relation.name}>
            <ToManyRelationSummaryEntry relation={relation} onClick={onRelationClick} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ToOneRelationSummaryEntry({
  relation,
  onClick,
}: Readonly<{ relation: EntityItemToOneRelation; onClick?: (relationName: string) => void }>) {
  const linkedItem = useEntityItemToOneRelation(relation);
  let count: number | null = null;
  if (linkedItem.isSuccess) count = linkedItem.data === null ? 0 : 1;

  return (
    <RelationSummaryEntry
      title={relation.profileRelation.title ?? relation.name}
      count={count}
      isLoading={linkedItem.isPending}
      onClick={onClick && (() => onClick(relation.name))}
    />
  );
}

function ToManyRelationSummaryEntry({
  relation,
  onClick,
}: Readonly<{ relation: EntityItemToManyRelation; onClick?: (relationName: string) => void }>) {
  const collection = useEntityItemToManyRelation(relation);
  const total = collection.data?.totalItems;

  return (
    <RelationSummaryEntry
      title={relation.profileRelation.title ?? relation.name}
      count={total?.count ?? null}
      isEstimated={total?.isEstimated}
      isLoading={collection.isPending}
      onClick={onClick && (() => onClick(relation.name))}
    />
  );
}

function RelationSummaryEntry({
  title,
  count,
  isEstimated,
  isLoading,
  onClick,
}: Readonly<{
  title: string;
  count: number | null;
  isEstimated?: boolean;
  isLoading: boolean;
  onClick?: () => void;
}>) {
  const content = (
    <>
      {title}
      <RelationCount count={count} isEstimated={isEstimated} isLoading={isLoading} />
    </>
  );
  const className = `${isLoading ? "opacity-45 " : ""}inline-flex h-[30px] items-center justify-center gap-2 rounded-lg border border-(--line-strong) bg-background dark:border-border px-2.5 text-[13px] font-semibold whitespace-nowrap text-foreground`;

  if (!onClick) return <span className={className}>{content}</span>;
  // While its count loads the chip is inactive, as the design draws it: a real disabled control.
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLoading}
      className={`${className} ${isLoading ? "cursor-not-allowed" : "cursor-pointer transition-colors hover:bg-accent"} focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]`}
    >
      {content}
    </button>
  );
}

/**
 * The chip's count pill. While the count loads the whole chip fades and a small bar stands in; a
 * count the API doesn't give leaves the chip without a pill. Estimates keep the "~" notation.
 */
function RelationCount({
  count,
  isEstimated = false,
  isLoading,
}: Readonly<{ count: number | null; isEstimated?: boolean; isLoading: boolean }>) {
  if (isLoading) {
    return (
      <span data-slot="relation-count">
        <Skeleton
          aria-hidden
          className="h-2.5 w-[18px] animate-none rounded-md bg-[#dfe8f0] dark:bg-border"
        />
        <span className="sr-only">Loading count</span>
      </span>
    );
  }
  if (count === null) return null;

  const description = `${isEstimated ? "about " : ""}${count.toLocaleString()} ${count === 1 ? "result" : "results"}`;
  return (
    <span
      data-slot="relation-count"
      title={description}
      className={`inline-grid h-5 min-w-[22px] place-items-center rounded-full border bg-muted px-[7px] text-[11.5px] font-bold ${count === 0 ? "text-muted-foreground" : "text-(--text-dim) dark:text-muted-foreground"}`}
    >
      <span aria-hidden>{`${count.toLocaleString()}${isEstimated ? "~" : ""}`}</span>
      <span className="sr-only">{description}</span>
    </span>
  );
}
