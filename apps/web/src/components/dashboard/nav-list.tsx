"use client";

import { ChevronDown } from "lucide-react";
import * as React from "react";

import type {
  MenuAction,
  MenuActionId,
  MenuItem,
  MenuItemId,
  MenuSubItem,
} from "@/lib/dashboard-menu";
import { cn } from "@/lib/utils";

interface NavListProps {
  items: MenuItem[];
  selectedItemId: MenuItemId | null;
  expanded: Set<MenuItemId>;
  collapsed: boolean;
  disabledActions?: Partial<Record<MenuActionId, string>>;
  onSelect: (id: MenuItemId) => void;
  onToggle: (id: MenuItemId) => void;
  onAction: (action: MenuAction) => void;
}

/**
 * The three-level sidebar list.
 *
 * Design language: full-bleed rows separated by dividers, with depth carried by
 * indentation, a recessed panel, and a left rail. A **solid** rail marks a
 * place you can go; a **dashed** one marks a command.
 *
 * Clicking a group or a shelf is disclosure only — it never moves the
 * selection. Only leaves are destinations.
 */
export function NavList({
  items,
  selectedItemId,
  expanded,
  collapsed,
  disabledActions,
  onSelect,
  onToggle,
  onAction,
}: NavListProps) {
  return (
    <ul className="flex flex-col">
      {items.map((item) => {
        const isGroup = Boolean(item.children?.length);
        const isSelected = selectedItemId === item.id;
        const hasSelectedChild = Boolean(
          item.children?.some(
            (sub) => sub.id === selectedItemId || sub.children?.some((c) => c.id === selectedItemId),
          ),
        );
        const isExpanded = expanded.has(item.id);

        return (
          <li key={item.id}>
            <button
              type="button"
              title={collapsed ? item.label : item.description}
              aria-expanded={isGroup ? isExpanded : undefined}
              onClick={() => (isGroup ? onToggle(item.id) : onSelect(item.id))}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-center gap-3 border-b border-l-2 border-b-border py-3 text-left text-sm font-medium transition-colors",
                collapsed ? "justify-center px-0" : "px-3",
                isSelected
                  ? "border-l-primary bg-primary/12 text-foreground"
                  : hasSelectedChild
                    ? "border-l-primary/70 bg-primary/5 text-foreground"
                    : "border-l-transparent text-text-subtle hover:bg-accent/40 hover:text-foreground active:bg-accent/60",
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
              {isGroup && !collapsed && (
                <ChevronDown
                  className={cn(
                    "ml-auto h-4 w-4 shrink-0 text-text-subtle transition-transform duration-200",
                    isExpanded && "-rotate-180",
                  )}
                />
              )}
            </button>

            {isGroup && (
              /*
               * Grid rows rather than max-height: an animated max-height has to
               * guess a ceiling, and a list longer than the guess simply clips.
               */
              <div
                className={cn(
                  "grid transition-[grid-template-rows] duration-200 ease-out",
                  isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                )}
                // `inert` while shut so the collapsed rows leave the tab order
                // instead of being focusable behind a zero-height container.
                {...(!isExpanded ? { inert: true } : {})}
              >
                <div className="min-h-0 overflow-hidden">
                  <div
                    className={cn(
                      "border-b border-border bg-secondary/40",
                      collapsed ? "pl-4" : "pl-5",
                    )}
                  >
                    {item.actions?.map((action) => (
                      <ActionRow
                        key={action.id}
                        action={action}
                        collapsed={collapsed}
                        disabledReason={disabledActions?.[action.id]}
                        onRun={() => onAction(action)}
                      />
                    ))}

                    <ul>
                      {item.children?.map((sub, index) => (
                        <SubItemRow
                          key={sub.id}
                          subItem={sub}
                          isLast={index === (item.children?.length ?? 0) - 1}
                          selectedItemId={selectedItemId}
                          expanded={expanded}
                          collapsed={collapsed}
                          onSelect={onSelect}
                          onToggle={onToggle}
                        />
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function SubItemRow({
  subItem,
  isLast,
  selectedItemId,
  expanded,
  collapsed,
  onSelect,
  onToggle,
}: {
  subItem: MenuSubItem;
  isLast: boolean;
  selectedItemId: MenuItemId | null;
  expanded: Set<MenuItemId>;
  collapsed: boolean;
  onSelect: (id: MenuItemId) => void;
  onToggle: (id: MenuItemId) => void;
}) {
  // A shelf is a sub-item that is itself a list rather than a panel.
  const isShelf = Boolean(subItem.children?.length);
  const isSelected = selectedItemId === subItem.id;
  const onPath = Boolean(subItem.children?.some((child) => child.id === selectedItemId));
  const isExpanded = expanded.has(subItem.id);

  return (
    <li>
      <button
        type="button"
        title={collapsed ? subItem.label : subItem.description}
        onClick={() => (isShelf ? onToggle(subItem.id) : onSelect(subItem.id))}
        className={cn(
          "flex w-full cursor-pointer items-center gap-2.5 border-b border-l-2 border-b-border/50 py-3 text-left text-sm transition-colors",
          collapsed ? "justify-center px-0" : "px-3",
          isLast && !isShelf && "border-b-0",
          isSelected
            ? "border-l-primary bg-primary/12 font-medium text-foreground"
            : onPath
              ? "border-l-primary/70 bg-primary/5 font-medium text-foreground"
              : "border-l-border-strong/60 text-text-subtle hover:bg-accent/40 hover:text-foreground active:bg-accent/60",
        )}
      >
        <subItem.icon className={cn("h-3.5 w-3.5 shrink-0", isSelected && "text-primary")} />
        {!collapsed && <span className="truncate">{subItem.label}</span>}
        {isShelf && !collapsed && (
          <ChevronDown
            className={cn(
              "ml-auto h-3.5 w-3.5 shrink-0 text-text-subtle transition-transform duration-200",
              isExpanded && "-rotate-180",
            )}
          />
        )}
      </button>

      {isShelf && (
        <div
          className={cn(
            "grid transition-[grid-template-rows] duration-200 ease-out",
            isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
          {...(!isExpanded ? { inert: true } : {})}
        >
          <div className="min-h-0 overflow-hidden">
            <ul className={collapsed ? "pl-0" : "pl-4"}>
              {subItem.children?.map((child) => (
                <li key={child.id}>
                  <button
                    type="button"
                    title={collapsed ? child.label : child.description}
                    onClick={() => onSelect(child.id)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2.5 border-b border-l-2 border-b-border/50 bg-secondary/60 py-2 text-left text-xs transition-colors",
                      collapsed ? "justify-center px-0" : "px-3",
                      selectedItemId === child.id
                        ? "border-l-primary bg-primary/12 font-medium text-foreground"
                        : "border-l-border-strong/60 text-text-subtle hover:border-l-foreground/40 hover:bg-accent/40 hover:text-foreground",
                    )}
                  >
                    <child.icon className="h-3.5 w-3.5 shrink-0" />
                    {!collapsed && <span className="truncate">{child.label}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </li>
  );
}

function ActionRow({
  action,
  collapsed,
  disabledReason,
  onRun,
}: {
  action: MenuAction;
  collapsed: boolean;
  disabledReason?: string;
  onRun: () => void;
}) {
  const disabled = Boolean(disabledReason);
  return (
    <button
      type="button"
      disabled={disabled}
      // Shown-but-disabled with the reason attached, rather than hidden: a
      // control that vanishes reads as a bug, one that explains itself does not.
      title={disabledReason ?? action.label}
      onClick={onRun}
      className={cn(
        "flex w-full cursor-pointer items-center gap-2.5 border-b border-l-2 border-b-border/50 [border-left-style:dashed] py-3 text-left text-sm font-medium transition-colors",
        collapsed ? "justify-center px-0" : "px-3",
        disabled
          ? "cursor-not-allowed border-l-border-strong/40 text-text-subtle/60"
          : "border-l-primary/40 text-primary hover:border-l-primary hover:bg-primary/10 active:bg-primary/15",
      )}
    >
      <action.icon className="h-3.5 w-3.5 shrink-0" />
      {!collapsed && <span className="truncate">{action.label}</span>}
    </button>
  );
}
