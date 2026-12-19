import { describe, expect, it } from "vitest";
import { searchPath } from "../../shared/utils/searchPath";
import { EMPTY_CRITERIA, parseSearchCriteria } from "./searchCriteria";

function criteriaOf(path: string) {
  return parseSearchCriteria(new URL(path, "http://localhost").searchParams);
}

describe("searchPath", () => {
  it("links to the bare search page without filters", () => {
    expect(searchPath()).toBe("/search");
    expect(searchPath({ city: "  ", type: "" })).toBe("/search");
  });

  it("writes filters the search page reads back", () => {
    const path = searchPath({
      city: " Yaoundé ",
      neighborhood: "Mvog-Mbi",
      type: "studio",
      priceMax: 100_000,
    });
    expect(criteriaOf(path)).toEqual({
      ...EMPTY_CRITERIA,
      city: "Yaoundé",
      neighborhood: "Mvog-Mbi",
      types: ["studio"],
      priceMax: 100_000,
    });
  });
});
