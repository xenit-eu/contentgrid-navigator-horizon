import { queryOptions } from "@tanstack/react-query";
import { HalObject } from "@contentgrid/hal";
import type { Link } from "@contentgrid/hal";
import type { HalFormsTemplate } from "@contentgrid/hal-forms";
import { resolveTemplate } from "@contentgrid/hal-forms";
import halFormCodecs from "@contentgrid/hal-forms/codecs";
import { createValues } from "@contentgrid/hal-forms/values";
import type { HalFormValues } from "@contentgrid/hal-forms/values";
import { cgRels } from "../api";
import type { TypedFetch } from "../api/client";
import { fetchHal } from "../api/hal-client";
import type {
  EntityInstanceDeleteRequestSpec,
  EntityInstanceUpdateRequestSpec,
} from "../api/requests";
import type { FieldValueMap } from "../field-value";
import { queryKeys } from "../query-keys";
import type { EntityItemShape } from "../shapes";
import type { QueryOptionsOverride } from "../utils/query-options-override";
import { sortRetentionPeriods } from "./archiving";
import type { ProfileAttribute } from "./attribute-profile";
import { EntityItemToManyRelation } from "./entity-item-to-many-relation";
import { EntityItemToOneRelation } from "./entity-item-to-one-relation";
import { type EntityItemRevision, parseRevision } from "./entity-item-version-history";
import type ProfileEntity from "./entity-profile";
import { UpdateHalFormTemplate } from "./extended-forms/update-form";

const ENTITY_ITEM_STALE_TIME = 30 * 1000; // 30 seconds

/**
 * Represents a single entity instance (entity-item resource) with typed attribute access.
 *
 * Wraps a HAL entity-item response and provides structured access to attributes,
 * content links, and update operations. Attributes are classified by kind (plain,
 * content, nested, unknown) and optionally linked to their profile metadata.
 *
 * @example
 * ```typescript
 * const item = new EntityItem(halObject, profileEntity);
 *
 * // Access all attributes
 * item.attributes.forEach(attr => {
 *   console.log(attr.value.name, attr.value.kind);
 * });
 *
 * // Filter user-defined attributes
 * const userAttrs = item.userDefinedAttributes;
 *
 * // Build an update request from the item's `default` template
 * const request = item.editEntityRequest(values);
 * ```
 */
export class EntityItem {
  // ========================================
  // Static Query Options Factories
  // ========================================

  public static fetchByUrlQuery(
    apiFetch: TypedFetch,
    url: string,
    profileEntity: ProfileEntity,
    override: QueryOptionsOverride<EntityItem, Error> = {},
  ) {
    return queryOptions({
      queryKey: queryKeys.entityItem.byUrl(profileEntity, url),
      queryFn: async () => {
        const { object, etag } = await fetchHal<EntityItemShape>(apiFetch, new Request(url));
        return new EntityItem(object, profileEntity, etag);
      },
      staleTime: ENTITY_ITEM_STALE_TIME,
      gcTime: 5 * 60 * 1000,
      retry: 3,
      ...override,
    });
  }

  // ========================================
  // Constructor & Instance Properties
  // ========================================

  /**
   * @param halItem - The HAL entity-item resource from the API
   * @param profileEntity - The entity profile providing schema metadata
   * @param etag - ETag from the response header; pass as `If-Match` on update/delete requests to
   *   this entity item (RFC 9110). It is the entity-item resource's ETag only — its content
   *   attributes and to-one relations are separate conditional-request resources with their own.
   * @param isReadOnly - Whether this is a read-only copy; see `toReadOnly()`
   * @param revision - For a historical version of the item (`fromRevision`), its revision metadata
   */
  public constructor(
    public readonly halItem: HalObject<EntityItemShape>,
    public readonly profileEntity: ProfileEntity,
    public readonly etag: string | null = null,
    public readonly isReadOnly: boolean = false,
    public readonly revision: EntityItemRevision | null = null,
  ) {}

  /**
   * A historical version of an item: the resource a version history entry's `self` link points
   * at. It is read-only (the server sends no templates and no relation links on it), its
   * `cg:content` links point at the files of that version, and the server's `revision` object is
   * read into `revision` instead of being shown as an attribute.
   */
  public static fromRevision(
    halItem: HalObject<EntityItemShape>,
    profileEntity: ProfileEntity,
  ): EntityItem {
    const { revision: rawRevision, ...rest } = halItem.data as EntityItemShape & {
      revision?: unknown;
    };
    const revision = parseRevision(rawRevision);
    // Only the server's revision object is taken out; an attribute that happens to be called
    // "revision" (no revision number in it) stays an attribute.
    const data = revision === null ? halItem.data : (rest as EntityItemShape);
    const readOnly = { ...data };
    delete readOnly._templates;
    return new EntityItem(
      new HalObject<EntityItemShape>(readOnly),
      profileEntity,
      null,
      true,
      revision,
    );
  }

  /** Whether this is a historical version of the item rather than its current state. */
  public get isHistoricalVersion(): boolean {
    return this.revision !== null;
  }

  /**
   * The item's `cg:version-history` link, present only on the current item of an entity that
   * keeps versions; `null` otherwise. Its absence means the item has no version history to show.
   */
  public get versionHistoryLink(): Link | null {
    return this.halItem.links.findLink(cgRels["version-history"]);
  }

  /**
   * The `cg:current-version` link: the version in the item's history that is its current state,
   * or `null` when the item has none the user may read.
   */
  public get currentVersionLink(): Link | null {
    return this.halItem.links.findLink(cgRels["current-version"]);
  }

  /**
   * A copy of this item that offers no way to change anything: its HAL-FORMS templates are
   * removed, so every template-gated operation (update, delete, set/clear/add a relation) is
   * absent, and the operations that have no template of their own (uploading content, unlinking
   * one item of a to-many relation, deleting a linked item) check `isReadOnly`. Links stay, so
   * the item's content, relations and linked items can still be shown.
   */
  public toReadOnly(): EntityItem {
    if (this.isReadOnly) return this;
    const data = { ...this.halItem.data };
    delete data._templates;
    return new EntityItem(
      new HalObject<EntityItemShape>(data),
      this.profileEntity,
      this.etag,
      true,
      this.revision,
    );
  }

  // ========================================
  // Archiving (see `archiving.ts`)
  // ========================================

  /**
   * Whether this item is archived: its entity is archivable and its `archived` value is `true`.
   *
   * An archived item offers no way to change anything, like a read-only copy: `defaultTemplate`,
   * `deleteTemplate` and every relation template read as absent, and `canUploadContent` /
   * `canUnlinkItem` are `false` (`isLocked`). This is decided here, on purpose, rather than left
   * to the templates: the server still sends the update and delete templates on an archived item
   * to users who may change it (admins), but the Navigator never offers changes to one.
   */
  public get isArchived(): boolean {
    const attributes = this.profileEntity.archiveAttributes;
    return attributes !== null && this.halItem.data[attributes.archivedAttributeName] === true;
  }

  /** The stored retention period, or `null` when the entity is not archivable or none is set. */
  public get retentionPeriod(): string | null {
    const attributes = this.profileEntity.archiveAttributes;
    if (attributes === null) return null;
    const value = this.halItem.data[attributes.retentionPeriodAttributeName];
    return typeof value === "string" && value !== "" ? value : null;
  }

  /**
   * Whether nothing about this item may be changed from the Navigator: a read-only copy
   * (`toReadOnly()`) or an archived item (`isArchived`).
   */
  public get isLocked(): boolean {
    return this.isReadOnly || this.isArchived;
  }

  /**
   * The item's HAL data as the template getters see it: without `_templates` when the item is
   * archived, so every template-gated operation reads as not permitted.
   */
  public get templateSource(): EntityItemShape {
    if (!this.isArchived) return this.halItem.data;
    const data = { ...this.halItem.data };
    delete data._templates;
    return data;
  }

  /**
   * Whether the archive action may be offered: the entity is archivable, the item is not locked
   * (archived or read-only), and its update template has both the `archived` and the
   * `retention_period` property (so the user may update it, and the update can set both).
   */
  public get canArchive(): boolean {
    const attributes = this.profileEntity.archiveAttributes;
    const template = this.defaultTemplate;
    if (attributes === null || this.isLocked || template === null) return false;
    const names = new Set((template.properties ?? []).map(({ name }) => name));
    return (
      names.has(attributes.archivedAttributeName) &&
      names.has(attributes.retentionPeriodAttributeName)
    );
  }

  /**
   * The retention periods the archive dialog offers, shortest first: the inline options of the
   * update template's `retention_period` property, else the attribute's allowed values.
   */
  public get retentionPeriodOptions(): readonly string[] {
    const attributes = this.profileEntity.archiveAttributes;
    if (attributes === null) return [];
    const property = this.defaultTemplate?.properties?.find(
      ({ name }) => name === attributes.retentionPeriodAttributeName,
    );
    const { options } = property ?? {};
    const inline =
      options?.isInline() && options.inline.length > 0
        ? options.inline.map((option) => String(options.toOption(option).value))
        : undefined;
    const values =
      inline ??
      this.profileEntity.getAttribute(attributes.retentionPeriodAttributeName)?.allowedValues ??
      [];
    return sortRetentionPeriods(values);
  }

  /**
   * The update values that archive this item with `retentionPeriod`: the item's current values
   * (the update is a PUT, which replaces the item, so every value is sent again) with `archived`
   * set to `true` and `retention_period` to `retentionPeriod`.
   *
   * @throws Error when the item may not be archived (`canArchive` is false)
   */
  public archiveFormValues(
    retentionPeriod: string,
  ): HalFormValues<EntityInstanceUpdateRequestSpec> {
    const attributes = this.profileEntity.archiveAttributes;
    const template = this.defaultTemplate;
    if (!this.canArchive || attributes === null || template === null) {
      throw new Error("Archive not permitted for this item");
    }
    return this.currentValuesFor(template)
      .withValue(attributes.archivedAttributeName, true)
      .withValue(attributes.retentionPeriodAttributeName, retentionPeriod);
  }

  /**
   * The update template exactly as the server sent it, ignoring the archive lock. Only for
   * unarchiving: the server sends it on an archived item to the users who may still update one
   * (admins), and that is the permission unarchiving needs.
   */
  private get serverUpdateTemplate(): HalFormsTemplate<EntityInstanceUpdateRequestSpec> | null {
    if (this.isReadOnly) return null;
    return resolveTemplate(this.halItem.data, "default");
  }

  /**
   * Whether the unarchive action may be offered: the item is archived (not a read-only copy) and
   * the server sent it an update template with the `archived` property, i.e. the user may still
   * update this archived item (admins only, under the archiving policies).
   */
  public get canUnarchive(): boolean {
    const attributes = this.profileEntity.archiveAttributes;
    const template = this.serverUpdateTemplate;
    if (attributes === null || !this.isArchived || template === null) return false;
    return (template.properties ?? []).some(
      ({ name }) => name === attributes.archivedAttributeName,
    );
  }

  /**
   * The update request that unarchives this item: its current values with `archived` set to
   * `false` and the retention period cleared (a retention period only applies to an archived
   * record; the PUT clears a value it leaves out). Encoded with the server's update template,
   * which the archive lock otherwise hides. Attach `If-Match` with `etag` before sending.
   *
   * @throws Error when the item may not be unarchived (`canUnarchive` is false)
   */
  public unarchiveEntityItemRequest(): Request {
    const attributes = this.profileEntity.archiveAttributes;
    const template = this.serverUpdateTemplate;
    if (!this.canUnarchive || attributes === null || template === null) {
      throw new Error("Unarchive not permitted for this item");
    }
    const values = this.currentValuesFor(template)
      .withoutValue(attributes.retentionPeriodAttributeName)
      .withValue(attributes.archivedAttributeName, false);
    return halFormCodecs.requireCodecFor(template).encode(values);
  }

  /** The item's current values as values of `template`, leaving out the ones without a value. */
  private currentValuesFor(
    template: HalFormsTemplate<EntityInstanceUpdateRequestSpec>,
  ): HalFormValues<EntityInstanceUpdateRequestSpec> {
    const decoded = halFormCodecs.requireCodecFor(template).decode({
      // The decoded representation is the item's own body, which is always JSON.
      contentType: "application/json",
      body: this.halItem.data,
    }).valueMap;
    return Object.entries(decoded).reduce(
      (values, [name, value]) =>
        value === undefined || value === null || value === ""
          ? values
          : values.withValue(name, value),
      createValues(template),
    );
  }

  private _updateTemplate?: UpdateHalFormTemplate | null;
  private _updateFormValues?: FieldValueMap | null;

  public get id(): string {
    return this.halItem.data.id;
  }
  /**
   * All content attribute links (cg:content) for this entity.
   * Content attributes store binary files (images, PDFs, etc.) in S3.
   *
   * @returns Array of content links with their attribute names
   */
  public get contentLinks(): readonly Link[] {
    return this.halItem.links.findLinks(cgRels.content);
  }

  /**
   * All attributes on this entity, excluding HAL/internal fields (those starting with `_`).
   *
   * Each attribute is typed as plain, content, nested, or unknown, and optionally
   * linked to its ProfileAttribute for schema metadata. Content attributes include
   * their binary content link.
   *
   * @returns All entity attributes with their profile metadata
   */
  public get attributes(): readonly EntityItemAttribute[] {
    return Object.entries(this.halItem.data)
      .filter(([attributeName]) => !attributeName.startsWith("_"))
      .map(([attributeName, attributeValue]) => {
        const profileAttribute = this.profileEntity.getAttribute(attributeName);
        const contentLink = this.halItem.links.findLink(cgRels.content, attributeName);

        if (contentLink) {
          return {
            value: new EntityItemAttributeContent(
              attributeName,
              attributeValue as ContentMetadata | null,
              contentLink,
            ),
            profileAttribute,
          };
        }

        return createEntityItemAttributeValue([attributeName, attributeValue], profileAttribute);
      });
  }

  /**
   * User-defined attributes only — excludes system-managed audit attributes
   * (created-date, created-by, modified-date, modified-by).
   *
   * Use this when rendering entity forms or displays where audit fields
   * should be shown separately or hidden.
   *
   * @returns Filtered attributes that are user-defined per the profile
   */
  public get userDefinedAttributes(): readonly EntityItemAttribute[] {
    return this.attributes.filter(
      (attr) =>
        attr.profileAttribute &&
        this.profileEntity.userDefinedAttributeNames.has(attr.profileAttribute.name),
    );
  }

  /**
   * System-managed audit attributes only (created-date, created-by, modified-date, modified-by).
   *
   * These are read-only fields automatically set by the platform.
   * Use this to display "created/modified" metadata separately from user data.
   *
   * @returns Filtered attributes that are audit fields per the profile
   */
  public get auditAttributes(): readonly EntityItemAttribute[] {
    return this.attributes.filter(
      (attr) =>
        attr.profileAttribute &&
        this.profileEntity.auditAttributeNames.has(attr.profileAttribute.name),
    );
  }

  /**
   * The system-managed created-date audit attribute, or `undefined` if the profile has none.
   */
  public get createdDate(): EntityItemAttribute | undefined {
    return this.auditAttributes.find((attr) => attr.profileAttribute?.isCreatedDate);
  }

  /**
   * The system-managed modified-date audit attribute, or `undefined` if the profile has none.
   */
  public get modifiedDate(): EntityItemAttribute | undefined {
    return this.auditAttributes.find((attr) => attr.profileAttribute?.isModifiedDate);
  }

  /**
   * The system-managed created-by audit attribute, or `undefined` if the profile has none.
   */
  public get createdBy(): EntityItemAttribute | undefined {
    return this.auditAttributes.find((attr) => attr.profileAttribute?.isCreatedBy);
  }

  /**
   * The system-managed modified-by audit attribute, or `undefined` if the profile has none.
   */
  public get modifiedBy(): EntityItemAttribute | undefined {
    return this.auditAttributes.find((attr) => attr.profileAttribute?.isModifiedBy);
  }

  /**
   * Look up a single attribute by name.
   *
   * @param name - The attribute name (e.g. "number", "supplier")
   * @returns The matching attribute, or undefined if this item has no attribute by that name
   */
  public findAttribute(name: string): EntityItemAttribute | undefined {
    return this.attributes.find((attr) => attr.value.name === name);
  }

  public get selfLink(): Link {
    return this.halItem.self;
  }

  /**
   * The HAL-FORMS "default" template for updating this entity; its `method` and `contentType`
   * drive the update request.
   *
   * Returns `null` if the current user lacks update permission or the template is missing.
   * Use this template to build update forms and encode mutation payloads.
   *
   * @returns Update template or null if not available
   */
  public get defaultTemplate(): HalFormsTemplate<EntityInstanceUpdateRequestSpec> | null {
    return resolveTemplate(this.templateSource, "default");
  }

  /**
   * Encode attribute update values into a Request using the HAL-FORMS codec, with the method and
   * content type of the `default` template. The update replaces the item's values; a property
   * without a value is left out of the body (the codec cannot send `null`).
   *
   * Returns the Request — callers are responsible for executing it with `apiFetch`.
   * Include an `If-Match` header on the request to prevent concurrent update conflicts (RFC 9110).
   *
   * @param values - Attribute values of the update form
   * @returns Request ready to be sent with apiFetch
   */
  public editEntityRequest(values: HalFormValues<EntityInstanceUpdateRequestSpec>): Request {
    if (this.defaultTemplate === null) {
      throw new Error("Update not permitted: 'default' template absent");
    }
    const codec = halFormCodecs.requireCodecFor(this.defaultTemplate);
    return codec.encode(values);
  }

  /**
   * Whether the current user is permitted to update this entity item.
   *
   * Derived from `defaultTemplate` presence — the platform omits the template
   * when the ABAC policy denies update for this item/user combination.
   * Feature components must read this flag instead of re-checking raw templates.
   */
  public get canUpdate(): boolean {
    return this.defaultTemplate !== null;
  }

  /**
   * The update form (`_templates.default`) with its properties classified. `null` when the user
   * may not update this item. Prefill values come from `updateFormValues`.
   */
  public get updateTemplate(): UpdateHalFormTemplate | null {
    if (this._updateTemplate === undefined) {
      const template = this.defaultTemplate;
      this._updateTemplate =
        template === null ? null : new UpdateHalFormTemplate(template, this.profileEntity);
    }
    return this._updateTemplate;
  }

  /**
   * The item's current values as update-form values, keyed by property name: the item body
   * decoded through the `default` template's codec, for prefilling the update form (the template
   * carries no values). `null` when the user may not update this item.
   */
  public get updateFormValues(): FieldValueMap | null {
    if (this._updateFormValues === undefined) {
      const template = this.defaultTemplate;
      this._updateFormValues =
        template === null
          ? null
          : halFormCodecs.requireCodecFor(template).decode({
              // The decoded representation is the item's own body, which is always JSON.
              contentType: "application/json",
              body: this.halItem.data,
            }).valueMap;
    }
    return this._updateFormValues;
  }

  /**
   * The HAL-FORMS "delete" template for deleting this entity item.
   *
   * Returns `null` if the current user lacks delete permission or the template is missing.
   * Template absence is the platform's per-item ABAC signal — never assume permission.
   *
   * @returns Delete template or null if not available
   */
  public get deleteTemplate(): HalFormsTemplate<EntityInstanceDeleteRequestSpec> | null {
    return resolveTemplate(this.templateSource, "delete");
  }

  /**
   * Whether the current user is permitted to delete this entity item.
   *
   * Derived from `deleteTemplate` presence — the platform omits the template
   * when the ABAC policy denies delete for this item/user combination.
   * Feature components must read this flag instead of re-checking raw templates.
   */
  public get canDelete(): boolean {
    return this.deleteTemplate !== null;
  }

  /**
   * Encode a delete Request using the HAL-FORMS codec (driven by the `delete` template).
   *
   * The codec picks the `encodedToRequestUrl` encoder for DELETE (no request body),
   * which encodes any properties as URL query parameters.
   * Returns the Request — callers are responsible for executing it with `apiFetch`.
   * Include an `If-Match` header on the request to prevent concurrent conflicts (RFC 9110).
   *
   * @returns Request ready to be sent with apiFetch
   * @throws Error if the delete template is not present
   */
  public deleteEntityItemRequest(): Request {
    if (this.deleteTemplate === null) {
      throw new Error("Delete not permitted: 'delete' template absent");
    }
    const template = this.deleteTemplate;
    const codec = halFormCodecs.requireCodecFor(template);
    return codec.encode(createValues(template));
  }

  // ========================================
  // Relation Accessors
  // ========================================

  /**
   * All to-one relations visible on this item (i.e. the `cg:relation` link is present).
   *
   * Relations whose `cg:relation` link is absent (ABAC-hidden) are omitted — they cannot
   * be navigated or mutated by the current user.
   *
   * Order matches `profileEntity.toOneRelations`.
   */
  public get toOneRelations(): readonly EntityItemToOneRelation[] {
    return this.profileEntity.toOneRelations.flatMap((profileRelation) => {
      const link = this.halItem.links.findLink(cgRels.relation, profileRelation.name);
      if (!link) return [];
      return [new EntityItemToOneRelation(profileRelation.name, link, profileRelation, this)];
    });
  }

  /**
   * All to-many relations visible on this item (i.e. the `cg:relation` link is present).
   *
   * Relations whose `cg:relation` link is absent (ABAC-hidden) are omitted — they cannot
   * be navigated or mutated by the current user.
   *
   * Order matches `profileEntity.toManyRelations`.
   */
  public get toManyRelations(): readonly EntityItemToManyRelation[] {
    return this.profileEntity.toManyRelations.flatMap((profileRelation) => {
      const link = this.halItem.links.findLink(cgRels.relation, profileRelation.name);
      if (!link) return [];
      return [new EntityItemToManyRelation(profileRelation.name, link, profileRelation, this)];
    });
  }

  /**
   * Look up a to-one relation by name.
   *
   * Returns `undefined` when the profile has no matching to-one relation, or when the
   * `cg:relation` link is absent (ABAC-hidden).
   *
   * @param name - The relation name (e.g. "supplier")
   */
  public getToOneRelation(name: string): EntityItemToOneRelation | undefined {
    return this.toOneRelations.find((r) => r.name === name);
  }

  /**
   * Look up a to-many relation by name.
   *
   * Returns `undefined` when the profile has no matching to-many relation, or when the
   * `cg:relation` link is absent (ABAC-hidden).
   *
   * @param name - The relation name (e.g. "lineItems")
   */
  public getToManyRelation(name: string): EntityItemToManyRelation | undefined {
    return this.toManyRelations.find((r) => r.name === name);
  }

  /**
   * Look up any relation by name, regardless of cardinality.
   *
   * Returns `undefined` when no matching relation is present (unknown name, profile miss,
   * or ABAC-hidden link). The return type is a union — narrow by `instanceof` to access
   * cardinality-specific builders.
   *
   * @param name - The relation name (e.g. "supplier", "lineItems")
   */
  public getRelation(name: string): EntityItemToOneRelation | EntityItemToManyRelation | undefined {
    return this.getToOneRelation(name) ?? this.getToManyRelation(name);
  }

  // ========================================
  // Content Link Accessors (exception: no HAL-FORMS template)
  // ========================================

  /**
   * Resolves the `cg:content` link for a named content attribute.
   *
   * The presence of this link is the ABAC gate for binary content operations —
   * the platform omits it when the current user lacks permission to access the content.
   * Returns `null` when the link is absent.
   *
   * @param attributeName - The name of the content attribute
   * @returns The resolved Link, or null if absent
   */
  public contentLink(attributeName: string): Link | null {
    return this.halItem.links.findLink(cgRels.content, attributeName) ?? null;
  }

  /**
   * Whether the current user is permitted to upload (PUT) binary content for this attribute.
   *
   * Derived from `contentLink` presence — the platform omits the link when the
   * ABAC policy denies content access for this item/user combination. Always `false` on a
   * read-only item (`toReadOnly()`), whose content link stays for showing the content.
   *
   * @param attributeName - The name of the content attribute
   * @returns true when upload is permitted
   */
  public canUploadContent(attributeName: string): boolean {
    return !this.isLocked && this.contentLink(attributeName) !== null;
  }

  /**
   * Builds a PUT Request for uploading binary content to a content attribute.
   *
   * This is the ONE allowed exception to the HAL-FORMS template rule — binary content
   * has no `_templates` entry, so the Request is constructed directly from the
   * `cg:content` link href. The link presence is the ABAC gate.
   *
   * The request is NOT executed here. Use `contentFetch` (not `apiFetch`) to send it —
   * `contentFetch` omits the `Accept: application/hal+json` header.
   *
   * The file goes in a `multipart/form-data` body, which carries its name and type. (A
   * `Content-Disposition` header would be blocked by the platform's CORS policy.)
   *
   * The request is always conditional, on the content's own ETag (from a GET/HEAD/PUT on the
   * `cg:content` link) — never the entity item's ETag, which is a different resource:
   * - `contentEtag` given: `If-Match: <contentEtag>` — only replace the file the caller last saw.
   * - `contentEtag` null (the attribute holds no file): `If-None-Match: *` — only store this if the
   *   attribute has no file yet.
   *
   * Either way, if someone else stored a file in the meantime, the server answers 412 instead of
   * overwriting it.
   *
   * @param attributeName - The name of the content attribute
   * @param file - The file to upload
   * @param contentEtag - The ETag of the stored content, or null when the attribute holds no file
   * @param filename - The name to store the file under; the file's own name when omitted
   * @param mimetype - The media type to store the file under; the file's own type when omitted. A
   *   different one goes in the multipart part's `Content-Type`.
   * @returns Request ready to be sent with contentFetch
   * @throws Error if the cg:content link is absent (ABAC deny)
   */
  public uploadContentRequest(
    attributeName: string,
    file: File,
    contentEtag: string | null,
    filename: string = file.name,
    mimetype?: string,
  ): Request {
    const link = this.contentLink(attributeName);
    if (link === null) {
      throw new Error(
        `Content upload not permitted for attribute '${attributeName}': cg:content link absent`,
      );
    }

    const body = new FormData();
    const part =
      mimetype && mimetype !== file.type ? new File([file], filename, { type: mimetype }) : file;
    body.append("file", part, filename);

    return new Request(link.href, {
      method: "PUT",
      body,
      // A truthiness check, not `=== null`: a missing ETag (`undefined`, e.g. from a caller still
      // on the old two-argument signature) must never become a literal `If-Match: undefined`.
      headers: contentEtag ? { "If-Match": contentEtag } : { "If-None-Match": "*" },
    });
  }

  /**
   * Builds a DELETE Request that removes the stored file of a content attribute.
   *
   * Same exception to the HAL-FORMS template rule as upload and download: binary content has no
   * `_templates` entry, so the Request is built from the `cg:content` link href, whose presence is
   * the ABAC gate. Send it with `contentFetch`.
   *
   * The request is conditional on the content's own ETag (`If-Match`) — never the entity item's
   * ETag, which is a different resource.
   *
   * @param attributeName - The name of the content attribute
   * @param contentEtag - The ETag of the stored content
   * @returns Request ready to be sent with contentFetch
   * @throws Error if the cg:content link is absent (ABAC deny)
   */
  public deleteContentRequest(attributeName: string, contentEtag: string): Request {
    const link = this.contentLink(attributeName);
    if (link === null) {
      throw new Error(
        `Content removal not permitted for attribute '${attributeName}': cg:content link absent`,
      );
    }
    return new Request(link.href, { method: "DELETE", headers: { "If-Match": contentEtag } });
  }

  /**
   * Builds a GET Request for downloading binary content from a content attribute.
   *
   * This is the ONE allowed exception to the HAL-FORMS template rule — binary content
   * has no `_templates` entry, so the Request is constructed directly from the
   * `cg:content` link href. The link presence is the ABAC gate.
   *
   * The request is NOT executed here. Use `contentFetch` (not `apiFetch`) to send it —
   * `contentFetch` omits the `Accept: application/hal+json` header.
   *
   * Optionally adds a `Range` header for partial content requests (206 Partial Content).
   *
   * @param attributeName - The name of the content attribute
   * @param opts - Optional range for partial downloads
   * @returns Request ready to be sent with contentFetch
   * @throws Error if the cg:content link is absent (ABAC deny)
   */
  public downloadContentRequest(
    attributeName: string,
    opts?: { range?: { start: number; end?: number } },
  ): Request {
    const link = this.contentLink(attributeName);
    if (link === null) {
      throw new Error(
        `Content download not permitted for attribute '${attributeName}': cg:content link absent`,
      );
    }

    const headers: Record<string, string> = {};

    if (opts?.range !== undefined) {
      const { start, end } = opts.range;
      headers["Range"] = end === undefined ? `bytes=${start}-` : `bytes=${start}-${end}`;
    }

    return new Request(link.href, {
      method: "GET",
      headers,
    });
  }
}

/**
 * Discriminator for entity attribute value types.
 * Use `attribute.value.kind` to narrow the type in a switch statement.
 */
export enum AttributeKind {
  /** String, string list, number, boolean, or null value */
  PLAIN,
  /** Binary content stored in S3 (file/image/document) */
  CONTENT,
  /** Nested object with embedded attributes */
  NESTED,
  /** Unknown/unsupported type */
  UNKNOWN,
}

/**
 * An entity attribute with its typed value and optional profile metadata.
 *
 * The `value` discriminated union provides type-safe access to attribute data.
 * The optional `profileAttribute` links to schema information (type, title, constraints).
 */
export type EntityItemAttribute = {
  value: EntityItemAttributeKind;
  profileAttribute?: ProfileAttribute;
};

type EntityItemAttributeKind =
  | EntityItemAttributePlain
  | EntityItemAttributeContent
  | EntityItemAttributeNested
  | EntityItemAttributeUnknown;

/**
 * Factory function to create an EntityItemAttribute from a raw attribute entry.
 *
 * Inspects the value type and creates the appropriate attribute kind:
 * - Plain values (string/string[]/number/boolean/null) → EntityItemAttributePlain
 * - Objects → EntityItemAttributeNested (with recursive profile lookup)
 * - Other types → EntityItemAttributeUnknown
 *
 * @param attributeName - Name of the attribute
 * @param attributeValue - Raw JSON value from the API
 * @param profileAttribute - Optional profile metadata for this attribute
 * @returns Complete EntityItemAttribute with typed value and profile link
 */
function createEntityItemAttributeValue(
  [attributeName, attributeValue]: [string, unknown],
  profileAttribute?: ProfileAttribute,
): EntityItemAttribute {
  let value: EntityItemAttributeKind;

  if (isPlainValue(attributeValue)) {
    value = new EntityItemAttributePlain(attributeName, attributeValue);
  } else if (typeof attributeValue === "object") {
    value = new EntityItemAttributeNested(
      attributeName,
      attributeValue as Record<string, unknown>,
      profileAttribute,
    );
  } else {
    value = new EntityItemAttributeUnknown(attributeName);
  }

  return {
    value,
    profileAttribute,
  };
}

/**
 * Base interface for all attribute value types.
 * Provides the discriminator `kind` and the attribute `name`.
 */
interface EntityItemAttributeBase<T extends AttributeKind> {
  readonly kind: T;
  readonly name: string;
}

/**
 * The value of a plain attribute: a JSON scalar, `null`, or a list of strings
 * (a `string_set` attribute).
 */
export type PlainAttributeValue = string | readonly string[] | number | boolean | null;

/**
 * A plain attribute: string, list of strings, number, boolean, or null.
 *
 * Represents primitive JSON values (and string arrays) returned directly in the entity-item response.
 */
export class EntityItemAttributePlain implements EntityItemAttributeBase<AttributeKind.PLAIN> {
  readonly kind = AttributeKind.PLAIN;
  public constructor(
    public readonly name: string,
    public readonly value: PlainAttributeValue,
  ) {}
}

/**
 * Type guard for a list of strings (the value of a `string_set` attribute).
 */
function isStringSet(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

/**
 * Type guard for plain values: scalars, `null`, and lists of strings.
 *
 * `typeof` reports arrays as `"object"`, so string lists need their own check —
 * otherwise they would be treated as nested objects.
 */
function isPlainValue(value: unknown): value is PlainAttributeValue {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    isStringSet(value)
  );
}

/**
 * A binary content attribute (file/image/document).
 *
 * The actual file is stored in S3; this attribute holds metadata (filename, size, mimetype)
 * and a link to the binary content resource. Use the `link` to fetch or update the file.
 */
export class EntityItemAttributeContent implements EntityItemAttributeBase<AttributeKind.CONTENT> {
  readonly kind = AttributeKind.CONTENT;
  public constructor(
    public readonly name: string,
    public readonly metadata: ContentMetadata | null,
    public readonly link: Link,
  ) {}
}

/**
 * Metadata for a content attribute as returned in the entity-item response.
 * The binary data itself is fetched via the cg:content link.
 */
export interface ContentMetadata {
  /** File size in bytes */
  readonly length: number;
  /** MIME type (e.g., "application/pdf", "image/jpeg") */
  readonly mimetype: string;
  /** Original filename or null if not set */
  readonly filename: string | null;
}

/**
 * An attribute with an unknown or unsupported value type.
 *
 * Used as a fallback for values that are neither plain, content, nor object.
 * Typically indicates an unexpected API response or a new attribute type.
 */
export class EntityItemAttributeUnknown implements EntityItemAttributeBase<AttributeKind.UNKNOWN> {
  readonly kind = AttributeKind.UNKNOWN;
  public constructor(public readonly name: string) {}
}

/**
 * A nested object attribute with embedded sub-attributes.
 *
 * Represents a structured object field (e.g., `{street: "Main St", city: "NYC"}`).
 * The `attributes` getter recursively creates typed sub-attributes, linking each to its
 * embedded profile metadata if available.
 *
 * Supports deep nesting: nested objects can themselves contain nested objects.
 */
export class EntityItemAttributeNested implements EntityItemAttributeBase<AttributeKind.NESTED> {
  readonly kind = AttributeKind.NESTED;
  public constructor(
    public readonly name: string,
    private readonly value: Record<string, unknown> | null,
    private readonly profileAttribute?: ProfileAttribute,
  ) {}

  /**
   * Get nested attributes with profile metadata.
   * Uses embedded attributes from the parent ProfileAttribute for linking.
   */
  public get attributes(): readonly EntityItemAttribute[] {
    if (this.value === null) {
      return [];
    }

    return Object.entries(this.value).map(([name, value]) => {
      // Look up the profile for this nested attribute
      const nestedProfileAttribute = this.profileAttribute?.getEmbeddedAttribute(name);

      return createEntityItemAttributeValue([name, value], nestedProfileAttribute);
    });
  }
}
