import { describe, expect, it } from "vitest";
import { getGoogleMapsUrl } from "@/lib/maps";

describe("Google Maps helpers", () => {
  it("builds a Maps search URL from a full shop address", () => {
    const url = getGoogleMapsUrl({
      name: "Casa Caffe",
      address: "12 Republic Street",
      city: "Valletta",
      postcode: "VLT1111",
    });

    expect(url).toBe(
      "https://www.google.com/maps/search/?api=1&query=Casa%20Caffe%2C%2012%20Republic%20Street%2C%20Valletta%2C%20VLT1111%2C%20Malta",
    );
  });

  it("builds a Maps search URL from postcode-only addresses", () => {
    const url = getGoogleMapsUrl({
      name: "Birkirkara Shop",
      address: "BKR2191",
    });

    expect(url).toBe(
      "https://www.google.com/maps/search/?api=1&query=Birkirkara%20Shop%2C%20BKR2191%2C%20Malta",
    );
  });
});
