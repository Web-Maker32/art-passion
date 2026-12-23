import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CustomisationList } from "@/components/storefront/customisation-list";
import {
  customisationLines,
  readCustomisationSummary,
} from "@/lib/customisation";

describe("CustomisationList", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders nothing for an old order without customisation", () => {
    const { container } = render(
      <CustomisationList
        lines={customisationLines(readCustomisationSummary(null))}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("lists the choices and shows typed HTML as plain text", () => {
    render(
      <CustomisationList
        lines={[
          { label: "Colour", value: "Red" },
          { label: "Name to add", value: "<b>Ali</b>" },
        ]}
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Colour: Red",
      "Name to add: <b>Ali</b>",
    ]);
  });
});
