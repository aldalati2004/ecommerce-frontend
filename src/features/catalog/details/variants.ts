import type { Cart } from "@/features/cart/api";
import type { ProductOption } from "../product-options";

type Line = Pick<Cart["items"][number], "quantity" | "max_quantity">;

// Laravel config/cart.php default. Only existing cart lines expose the configured ceiling.
export function lineCapacity(line?: Line) {
  return line ? Math.max(0, (line.max_quantity ?? 0) - line.quantity) : 10;
}

// A variant can exist in the store without an inventory row in this branch.
export function remaining(stock: number | null | undefined, line?: Line) {
  if (!stock || !Number.isSafeInteger(stock) || stock < 1) return 0;
  return Math.max(0, Math.min(stock - (line?.quantity ?? 0), lineCapacity(line)));
}

export type Choice = Pick<ProductOption, "id" | "specs">;
type Selection = readonly string[];

export function dimensions(options: Choice[]) {
  if (options.length < 2) return [];
  // Incomplete or ambiguous attributes must never select an arbitrary SKU.
  const groups = options[0].specs.flatMap(({ name }) => {
    const values = new Set<string>();
    for (const option of options) {
      const rows = option.specs.filter(spec => spec.name === name);
      if (rows.length !== 1) return [];
      values.add(rows[0].value);
    }
    return values.size > 1 ? [{ name, values: [...values] }] : [];
  });
  const keys = options.map(option => JSON.stringify(attributes(option, groups)));
  return new Set(keys).size === options.length ? groups : [];
}

export function attributes(option: Choice, groups: { name: string }[]) {
  const specs = new Map(option.specs.map(({ name, value }) => [name, value]));
  return groups.map(group => specs.get(group.name)!);
}

export function matches(values: Selection, selection: Selection) {
  return selection.every((value, i) => value === values[i]);
}

// Earlier choices constrain later ones. Keep the previous suffix only if it
// still describes an exact SKU, otherwise ask the shopper to finish the choice.
export function choose(rows: string[][], previous: Selection, index: number, value: string) {
  const prefix = [...previous.slice(0, index), value];
  const next = [...prefix, ...previous.slice(index + 1)];
  return rows.some(row => matches(row, next)) ? next : prefix;
}

const colors = new Map([
  ["أسود", "black"], ["أبيض", "white"], ["رمادي", "gray"], ["أزرق", "blue"], ["أخضر", "green"],
  ["أحمر", "red"], ["أصفر", "yellow"], ["فضي", "silver"], ["ذهبي", "gold"], ["بني", "brown"],
]);

export function swatch(name: string, value: string) {
  if (!/^(?:colou?r|(?:ال)?لون)$/i.test(name)) return;
  if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) return value;
  const color = value.toLowerCase();
  return colors.get(color) ?? (Array.from(colors.values()).includes(color) ? color : undefined);
}
