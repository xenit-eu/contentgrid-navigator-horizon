import { useEffect, useRef, useState } from "react";
import type { ContentChanges, EntityItem } from "@contentgrid/navigator-data";

/** Reloads the item; the view that owns the item query supplies it. */
export type EntityItemRefetch = () => Promise<{
  readonly data?: EntityItem;
  readonly isSuccess: boolean;
}>;

/** For a caller that cannot reload the item: a refresh then leaves everything as it is. */
export const noRefetch: EntityItemRefetch = async () => ({ isSuccess: false });

/**
 * The open-state key of a relation's section. Relation names are customer-defined, so their keys
 * are prefixed to never match a built-in one (`"attributes"`, `"audit"`).
 */
export const relationSection = (relationName: string) => `relation:section:${relationName}`;

/** Open/closed state of the item's collapsible sections (`EntityItemSections`). */
export interface EntityItemSectionsState {
  /** Open state for a section, keyed by `"attributes"`, `"audit"` or `relationSection(name)`. */
  readonly openProps: (
    section: string,
    defaultOpen: boolean,
  ) => {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** `true` while the user has not toggled the section, so `open` is still its default. */
    isDefault: boolean;
  };
  /** Registers a section's element, so `revealRelation` can scroll to it. */
  readonly sectionRef: (section: string) => (element: HTMLElement | null) => void;
  /** Expands a relation's section and scrolls it into view — e.g. from `EntityItemRelationSummary`. */
  readonly revealRelation: (relationName: string) => void;
  /** Forgets every toggle, so each section is back at its default (`defaultOpen`). */
  readonly restoreDefaults: () => void;
}

function useEntityItemSectionsState(): EntityItemSectionsState {
  // Only sections the user has toggled are stored; the rest use their default.
  const [toggled, setToggled] = useState<ReadonlyMap<string, boolean>>(new Map());
  const elements = useRef(new Map<string, HTMLElement>());
  const refs = useRef(new Map<string, (element: HTMLElement | null) => void>());

  function setOpen(section: string, open: boolean) {
    setToggled((prev) => new Map(prev).set(section, open));
  }

  return {
    openProps: (section, defaultOpen) => ({
      open: toggled.get(section) ?? defaultOpen,
      onOpenChange: (open) => setOpen(section, open),
      isDefault: !toggled.has(section),
    }),
    sectionRef: (section) => {
      // One stable callback per section, so React doesn't detach and re-attach it every render.
      let ref = refs.current.get(section);
      if (!ref) {
        ref = (element) => {
          if (element) elements.current.set(section, element);
          else elements.current.delete(section);
        };
        refs.current.set(section, ref);
      }
      return ref;
    },
    revealRelation: (relationName) => {
      const section = relationSection(relationName);
      setOpen(section, true);
      requestAnimationFrame(() =>
        elements.current.get(section)?.scrollIntoView?.({ behavior: "smooth", block: "start" }),
      );
    },
    restoreDefaults: () => setToggled(new Map()),
  };
}

/**
 * Everything a variation needs about the shown `item`: the item itself, the `refetch` that reloads
 * it, its edit mode and the open state of its sections.
 *
 * While editing, `editedItem` is the version the form was opened on: a background refetch does not
 * change it, so the user's input stays and a save of an item that changed meanwhile is refused
 * (412). `shownItem` is that version while editing and `item` otherwise. `refresh` refetches the
 * item and moves the form onto the latest version. Edit mode belongs to one item, so it ends when
 * the page moves on to another item and stays closed when the page comes back to it.
 *
 * `onEditingChange` hears every change of edit mode, however it happens (opening or closing the
 * form, the page moving on to another item), and `false` when the caller unmounts while editing.
 * Pass a stable function (e.g. a `useState` setter): a new one on every render re-runs the
 * reporting effect, firing `false` and `true` again each time.
 *
 * `pendingContent` holds the unsaved file changes of the edit form. It lives here so the content
 * preview next to the form can show them too; `refresh` keeps them. `isSaving` is whether the form
 * is saving: the preview takes no file while it is. `contentFailures` holds the message of each
 * file change the last Save could not apply, by attribute name: the form remounts on the refresh
 * that follows, so they live here too. Changing an attribute's file through `setPendingContent`
 * clears its message.
 */
export function useEntityItemContext(
  item: EntityItem,
  refetch: EntityItemRefetch = noRefetch,
  onEditingChange?: (isEditing: boolean) => void,
) {
  const href = item.selfLink.href;
  const [editedItem, setEditedItem] = useState<EntityItem | null>(null);
  const [pendingContent, setPendingContent] = useState<ContentChanges>(new Map());
  const [contentFailures, setContentFailures] = useState<ReadonlyMap<string, string>>(new Map());
  const [isSaving, setIsSaving] = useState(false);
  const [shownHref, setShownHref] = useState(href);
  const sections = useEntityItemSectionsState();
  if (href !== shownHref) {
    setShownHref(href);
    setEditedItem(null);
    setPendingContent(new Map());
    setContentFailures(new Map());
    setIsSaving(false);
    // A toggle is for the item it was made on: every item starts with its sections at their
    // defaults, whether or not the page stayed mounted in between (e.g. a cached item).
    sections.restoreDefaults();
  }

  const isEditing = editedItem !== null;
  // We need this effect because edit mode also ends when the page navigates to another item (e.g.
  // when following a relation from the edit form).
  useEffect(() => {
    if (!isEditing) {
      return;
    }
    onEditingChange?.(true);
    // Register cleanup for when the dependencies change, this marks the end of edit mode
    return () => onEditingChange?.(false);
  }, [isEditing, onEditingChange]);

  const setIsEditing = (editing: boolean) => {
    setEditedItem(editing ? item : null);
    setPendingContent(new Map());
    setContentFailures(new Map());
    setIsSaving(false);
  };
  /** A user's change of the pending files; the failure of a file that changed is out of date. */
  const changePendingContent = (next: ContentChanges) => {
    setContentFailures((failures) => {
      const stillValid = [...failures].filter(
        ([attributeName]) =>
          pendingContent.has(attributeName) === next.has(attributeName) &&
          pendingContent.get(attributeName) === next.get(attributeName),
      );
      return stillValid.length === failures.size ? failures : new Map(stillValid);
    });
    setPendingContent(next);
  };
  const refresh = async () => {
    const result = await refetch();
    if (result.isSuccess && result.data) setEditedItem(result.data);
  };

  return {
    item,
    shownItem: editedItem ?? item,
    refetch,
    isEditing,
    editedItem,
    setIsEditing,
    refresh,
    sections,
    pendingContent,
    setPendingContent: changePendingContent,
    contentFailures,
    setContentFailures,
    isSaving,
    setIsSaving,
  };
}
