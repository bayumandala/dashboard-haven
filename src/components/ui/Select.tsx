import { useId, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover";
import { cn } from "../../lib/cn";

export interface ListboxOption<T extends string = string> {
  value: T;
  label: string;
}

export interface ListboxProps<T extends string = string> {
  value: T;
  options: readonly ListboxOption<T>[];
  onValueChange: (value: T) => void;
  "aria-label"?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export type SelectOption<T extends string = string> = ListboxOption<T>;
export type SelectProps<T extends string = string> = ListboxProps<T>;

export function Listbox<T extends string = string>({
  value,
  options,
  onValueChange,
  "aria-label": ariaLabel,
  placeholder,
  disabled,
  className,
}: ListboxProps<T>) {
  const [open, setOpen] = useState(false);
  const listboxId = useId();
  const selected = options.find((option) => option.value === value);
  const displayLabel = selected?.label ?? placeholder ?? "";

  function handleListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="option"]'),
    );
    if (buttons.length === 0) return;
    event.preventDefault();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number;
    if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = buttons.length - 1;
    } else if (index === -1) {
      nextIndex = event.key === "ArrowDown" ? 0 : buttons.length - 1;
    } else if (event.key === "ArrowDown") {
      nextIndex = Math.min(index + 1, buttons.length - 1);
    } else {
      nextIndex = Math.max(index - 1, 0);
    }
    buttons[nextIndex]?.focus();
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          aria-label={ariaLabel ? (displayLabel ? `${ariaLabel}: ${displayLabel}` : ariaLabel) : undefined}
          disabled={disabled}
          onKeyDown={(event) => {
            if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !disabled) {
              event.preventDefault();
              setOpen(true);
            }
          }}
          className={cn(
            "h-11 sm:h-9 w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm text-forest flex items-center justify-between gap-2 hover:bg-sand/30 active:bg-sand/60 disabled:opacity-50",
            className,
          )}
        >
          <span className="min-w-0 flex-1 truncate text-left">
            {displayLabel}
          </span>
          <ChevronDown size={14} aria-hidden className="shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] max-h-60 overflow-y-auto p-1"
      >
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className="flex flex-col"
          onKeyDown={handleListKeyDown}
        >
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onValueChange(option.value);
                  setOpen(false);
                }}
                className={cn(
                  "flex h-9 items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sage-soft/60",
                  isSelected && "bg-sage-soft/60 font-medium text-forest",
                )}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {isSelected ? (
                  <Check size={14} aria-hidden className="shrink-0" />
                ) : null}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export const Select = Listbox;
