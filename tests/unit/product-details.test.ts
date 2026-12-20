import { describe, expect, it } from "vitest";
import { attributes, choose, dimensions, matches, remaining, swatch } from "@/features/catalog/details/variants";

const choices = [["Gray", "S"], ["Gray", "M"], ["Black", "S"], ["Black", "L"]].map(([color, size], id) => ({
  id,
  specs: [{ name: "Color", value: color }, { name: "Model", value: "Bag" }, { name: "Size", value: size }],
}));
const groups = dimensions(choices);
const rows = choices.map(choice => attributes(choice, groups));

describe("customer product options", () => {
  it("derives only varying dimensions and uses names rather than spec order", () => {
    expect(groups).toEqual([{ name: "Color", values: ["Gray", "Black"] }, { name: "Size", values: ["S", "M", "L"] }]);
    expect(attributes({ ...choices[0], specs: choices[0].specs.toReversed() }, groups)).toEqual(["Gray", "S"]);
    expect(dimensions([choices[0]])).toEqual([]);
  });

  it("keeps compatible options and clears incompatible ones without selecting another SKU", () => {
    expect(choose(rows, rows[0], 0, "Black")).toEqual(["Black", "S"]);
    const partial = choose(rows, rows[1], 0, "Black");
    expect(partial).toEqual(["Black"]);
    expect(rows.some(row => matches(row, [...partial, "M"]))).toBe(false);
    expect(choose(rows, partial, 1, "L")).toEqual(["Black", "L"]);
  });

  it("requires explicit SKU selection for ambiguous or incomplete data", () => {
    expect(dimensions([...choices, { ...choices[0], id: 6 }])).toEqual([]);
    expect(dimensions([...choices, { id: 6, specs: [] }])).toEqual([]);
  });

  it("does not turn arbitrary labels into color styles", () => {
    expect(swatch("اللون", "رمادي")).toBe("gray");
    expect(swatch("Colour", "#bbb")).toBe("#bbb");
    expect(swatch("Finish", "Black")).toBeUndefined();
    expect(swatch("Color", "Ocean mist")).toBeUndefined();
  });

  it("never substitutes the line ceiling for a missing branch inventory", () => {
    expect(remaining(undefined)).toBe(0);
    expect(remaining(null, { quantity: 1, max_quantity: 10 })).toBe(0);
  });

  it("uses branch stock without a display ceiling and subtracts only the selected line", () => {
    expect(remaining(18)).toBe(18);
    for (const quantity of [9, 10, 11, 13, 19, 20, 21]) {
      expect(remaining(20, { max_quantity: 20, quantity })).toBe(Math.max(0, 20 - quantity));
    }
    expect(remaining(3)).toBe(3);
    expect(remaining(0)).toBe(0);
    expect(remaining(12, { max_quantity: 5, quantity: 3 })).toBe(2);
    expect(remaining(4, { max_quantity: 5, quantity: 3 })).toBe(1);
    expect(remaining(1, { max_quantity: 5, quantity: 3 })).toBe(0);
    expect(remaining(5, { max_quantity: null, quantity: 1 })).toBe(0);
  });
});
