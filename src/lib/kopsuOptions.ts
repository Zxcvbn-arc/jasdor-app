import type { MenuItem } from "@/types/store";
import { isOptionGroupVisible } from "@/lib/kopsu";

type Selection = Record<string, string[]>;

/** true jika ada variant yang cocok dengan pilihan ini (tanpa variants = selalu cocok). */
export function hasVariant(item: Pick<MenuItem, "variants">, selected: Selection): boolean {
  if (!item.variants?.length) return true;
  return item.variants.some((v) =>
    Object.entries(selected).every(([key, [id]]) => !(key in v.options) || v.options[key] === id)
  );
}

/** Pilihan grup-grup sebelum `groupId`, ditambah `choiceId`. */
export function selectionUpTo(
  item: Pick<MenuItem, "optionGroups">,
  selected: Selection,
  groupId: string,
  choiceId: string
): Selection {
  const groups = item.optionGroups.filter((g) => isOptionGroupVisible(g, selected));
  const earlier = groups.slice(0, groups.findIndex((g) => g.id === groupId));
  return {
    ...Object.fromEntries(earlier.map((g) => [g.id, selected[g.id] ?? []])),
    [groupId]: [choiceId],
  };
}

/** Ganti pilihan sesudahnya yang jadi tidak cocok (mis. pindah ke Hot saat Jumbo). */
export function fixSelection(item: MenuItem, selected: Selection): Selection {
  const next = { ...selected };
  for (const group of item.optionGroups) {
    if (!isOptionGroupVisible(group, next)) continue;
    const fits = (id: string) => hasVariant(item, selectionUpTo(item, next, group.id, id));
    const current = next[group.id]?.[0];
    if (!current || fits(current)) continue;
    const other = group.choices.find((c) => !c.soldOut && fits(c.id));
    if (other) next[group.id] = [other.id];
  }
  return next;
}