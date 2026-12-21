import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnnouncementBar } from "@/components/storefront/announcement-bar";
import { deliveryInfoLine } from "@/lib/site-config";

describe("AnnouncementBar", () => {
  it("puts the delivery line inside a labelled landmark", () => {
    render(<AnnouncementBar />);
    const landmark = screen.getByRole("complementary", {
      name: "Delivery information",
    });
    expect(landmark.textContent).toContain(deliveryInfoLine);
  });
});
