import { describe, expect, it } from "vitest";
import { metroSlots, metroState, metroStyle } from "./metroModel";

const slots = metroSlots();
const p = (id: string, color: string, population: number) => ({ id, color, population });

describe("metro centre", () => {
  it("has a stable set of lots inside the road loop", () => {
    expect(slots.length).toBeGreaterThan(20);
    expect(metroSlots()).toEqual(slots);
    for (const s of slots) {
      expect(Math.abs(s.x)).toBeLessThan(3.05);
      expect(Math.abs(s.z)).toBeLessThan(3.05);
    }
  });

  it("is empty with no residents and grows with total population", () => {
    expect(metroState(slots, [p("a", "#f00", 0)], 300).blocks).toHaveLength(0);
    const few = metroState(slots, [p("a", "#f00", 60), p("b", "#00f", 0)], 300);
    const many = metroState(slots, [p("a", "#f00", 260), p("b", "#00f", 180)], 300);
    expect(few.blocks.length).toBeGreaterThan(0);
    expect(many.blocks.length).toBeGreaterThan(few.blocks.length);
    expect(many.fill).toBeGreaterThan(few.fill);
    expect(many.blocks[0]!.grow).toBeGreaterThanOrEqual(few.blocks[0]!.grow);
  });

  it("tints blocks by population share and raises the tower for the leader", () => {
    const s = metroState(slots, [p("a", "#f00", 240), p("b", "#00f", 60)], 300);
    const red = s.blocks.filter((b) => b.accent === "#f00").length;
    const blue = s.blocks.filter((b) => b.accent === "#00f").length;
    expect(red).toBeGreaterThan(blue);
    expect(s.tower).toEqual({ progress: 0.8, color: "#f00" });
    expect(metroState(slots, [p("a", "#f00", 900)], 300).tower.progress).toBe(1);
  });
});

describe("metro block styles", () => {
  it("are stable and varied", () => {
    const styles = slots.map((s) => metroStyle(s));
    expect(slots.map((s) => metroStyle(s))).toEqual(styles);
    expect(new Set(styles.map((s) => s.roof)).size).toBe(3);
    expect(new Set(styles.map((s) => s.prop)).size).toBe(4);
    for (const st of styles) if (st.roof !== "flat") expect(st.prop === null || st.prop === "antenna").toBe(true);
  });
});
