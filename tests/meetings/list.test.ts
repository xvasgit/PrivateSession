import { describe, expect, it } from "vitest";
import { libraryPage } from "../../lib/meetings/list";

describe("libraryPage", () => {
  it.each([
    ["1", 1],
    ["7", 7],
  ])("accepts %s", (value, page) => {
    expect(libraryPage.parse(value)).toBe(page);
  });

  it.each([undefined, "", "0", "-3", "2.5", "abc", "1e99", ["1", "2"]])(
    "falls back to the first page for %s",
    (value) => {
      expect(libraryPage.parse(value)).toBe(1);
    },
  );
});
