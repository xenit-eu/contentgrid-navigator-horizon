import { type ReactNode, useRef, useState } from "react";
import { CaretDownIcon, CheckIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { Command as CommandPrimitive } from "cmdk";
import { cn } from "../lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "../primitives/command";
import { Input } from "../primitives/input";
import { Popover, PopoverContent, PopoverTrigger } from "../primitives/popover";

export interface GroupedSelectOption {
  readonly value: string;
  readonly label: string;
  /** A short type indicator shown next to the label, e.g. "Starts with" or "Integer". */
  readonly hint?: string;
  readonly icon?: ReactNode;
  /** Extra text the search field matches besides the label, e.g. a parameter name. */
  readonly keywords?: readonly string[];
}

export interface GroupedSelectGroup {
  readonly id: string;
  /** Group header; omit for a leading group without one. */
  readonly label?: string;
  readonly options: readonly GroupedSelectOption[];
}

export interface GroupedSelectProps {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly groups: readonly GroupedSelectGroup[];
  /** Accessible name of the trigger, e.g. "Search in". */
  readonly triggerLabel?: string;
  readonly size?: "sm" | "default";
  readonly className?: string;
  /**
   * Hide the selected option's label in the trigger (icon only): `true` always, `"below-sm"`
   * only on narrow screens.
   */
  readonly compact?: boolean | "below-sm";
  /** Show a search field above the options that narrows them by label and keywords. */
  readonly searchable?: boolean;
  readonly searchPlaceholder?: string;
  /** Shown instead of the options when the search matches none. */
  readonly emptyText?: string;
}

/**
 * A single-select with grouped options, each with an icon and a type hint, optionally with a
 * search field. The trigger shows the selected option's icon, label and hint. Built on
 * `Popover` + `Command`; knows nothing about what the options stand for.
 */
export function GroupedSelect({
  value,
  onValueChange,
  groups,
  triggerLabel,
  size = "default",
  className,
  compact = false,
  searchable = false,
  searchPlaceholder = "Search…",
  emptyText = "No matches",
}: Readonly<GroupedSelectProps>) {
  const [open, setOpen] = useState(false);
  const commandRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = groups.flatMap((group) => group.options).find((o) => o.value === value);

  function pick(optionValue: string) {
    onValueChange(optionValue);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-label={triggerLabel}
          aria-expanded={open}
          aria-haspopup="listbox"
          data-slot="grouped-select-trigger"
          data-size={size}
          className={cn(
            "border-input [&_svg:not([class*='text-'])]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 flex w-fit max-w-64 min-w-0 items-center justify-between gap-2 rounded-md border bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-9 data-[size=sm]:h-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
            className,
          )}
        >
          {selected && (
            <span className="flex min-w-0 items-center gap-1.5">
              {selected.icon}
              <span
                className={cn(
                  "truncate",
                  compact === true && "sr-only",
                  compact === "below-sm" && "max-sm:sr-only",
                )}
              >
                {selected.label}
              </span>
              {selected.hint && compact !== true && (
                <span
                  className={cn(
                    "truncate text-xs text-muted-foreground",
                    compact === "below-sm" && "max-sm:hidden",
                  )}
                >
                  {selected.hint}
                </span>
              )}
            </span>
          )}
          <CaretDownIcon className="size-4 opacity-50" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={8}
        // As tall as the options, but not leaving the viewport
        className="flex max-h-(--radix-popover-content-available-height) w-72 min-w-(--radix-popover-trigger-width) flex-col p-0"
        // Without a search field, focus the command root so its arrow keys work.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (inputRef.current ?? commandRef.current)?.focus();
        }}
      >
        {/* Mounted only while open, so the search and highlight reset on every open. */}
        <Command
          ref={commandRef}
          tabIndex={-1}
          label={triggerLabel}
          defaultValue={value}
          filter={matchOption}
          className="min-h-0 flex-1 outline-none"
        >
          {searchable && (
            <div className="relative p-1 pb-0">
              <MagnifyingGlassIcon
                className="pointer-events-none absolute top-3.5 left-4 size-4 text-muted-foreground"
                aria-hidden
              />
              {/* Our regular input; cmdk drives the filtering through it. */}
              <CommandPrimitive.Input asChild placeholder={searchPlaceholder}>
                <Input ref={inputRef} className="pl-9" />
              </CommandPrimitive.Input>
            </div>
          )}
          <CommandList
            label={triggerLabel}
            // A line between visible groups; cmdk hides groups without matches.
            className="max-h-none min-h-0 flex-1 [&_[cmdk-group]:not([hidden])~[cmdk-group]:not([hidden])]:border-t"
          >
            {groups.map((group) => (
              <CommandGroup key={group.id} heading={group.label}>
                {group.options.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    keywords={[option.label, ...(option.keywords ?? [])]}
                    aria-checked={option.value === value}
                    onSelect={() => pick(option.value)}
                    className="pr-8"
                  >
                    {option.icon}
                    <span className="truncate">{option.label}</span>
                    {option.hint && (
                      <span className="ml-auto pl-3 text-xs text-muted-foreground">
                        {option.hint}
                      </span>
                    )}
                    {option.value === value && (
                      <CheckIcon className="absolute right-2 size-4" aria-hidden />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
          {/* Outside the list: a listbox may only hold options and groups. */}
          <CommandEmpty>{emptyText}</CommandEmpty>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** cmdk filter: a case- and accent-insensitive substring match on the label and keywords. */
function matchOption(_value: string, search: string, keywords?: string[]): number {
  const needle = normalize(search.trim());
  if (needle === "") {
    return 1;
  }
  return keywords?.some((keyword) => normalize(keyword).includes(needle)) ? 1 : 0;
}

function normalize(text: string): string {
  // Same normalization as filter-options.ts (ê → e), maybe we should define it in one place and import
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}
