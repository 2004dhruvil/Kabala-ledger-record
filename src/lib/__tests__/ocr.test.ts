import { describe, expect, it } from "vitest";
import {
  extractNumber,
  fuzzyMatchFirm,
  fuzzyMatchItem,
  fuzzyMatchParty,
  normalizeIndicDigits,
  parseScannedDateToIso,
} from "../ocr";

describe("Gujarati & Devanagari OCR Parsing Helpers", () => {
  it("converts Gujarati and Devanagari digits to ASCII", () => {
    expect(normalizeIndicDigits("૪૯૭")).toBe("497");
    expect(normalizeIndicDigits("૧૦/૧૧/૨૫")).toBe("10/11/25");
    expect(normalizeIndicDigits("૧૭૨૫")).toBe("1725");
    expect(normalizeIndicDigits("४००")).toBe("400");
  });

  it("parses DD/MM/YY and Gujarati dates into YYYY-MM-DD", () => {
    expect(parseScannedDateToIso("૧૦/૧૧/૨૫")).toBe("2025-11-10");
    expect(parseScannedDateToIso("20-11-2025")).toBe("2025-11-20");
    expect(parseScannedDateToIso("2026-12-02")).toBe("2026-12-02");
  });

  it("extracts numeric quantities from handwritten strings", () => {
    expect(extractNumber("૪૦૦ બાચકા")).toBe(400);
    expect(extractNumber("૧,૭૨૫.૫૦")).toBe(1725.5);
    expect(extractNumber(50)).toBe(50);
  });

  it("fuzzy matches firm, party, and item against masters", () => {
    const firms = [
      { id: "firm-meghna", name: "Meghna Brokers", codePrefix: "MB" },
      { id: "firm-meet", name: "Meet Broker", codePrefix: "MEET" },
    ];
    expect(fuzzyMatchFirm("MEGHNA BROKERS", firms)?.id).toBe("firm-meghna");

    const parties = [
      { id: "p1", name: "Shreeji Agro Rice Mill", city: "Bavla" },
      { id: "p2", name: "લક્ષ્મી ટ્રેડિંગ કંપની", city: "Vadodara" },
    ];
    expect(fuzzyMatchParty("Shreeji Agro", "Bavla", parties)?.id).toBe("p1");
    expect(fuzzyMatchParty("લક્ષ્મી ટ્રેડિંગ", "Vadodara", parties)?.id).toBe("p2");

    const items = [
      { id: "i1", nameEn: "Kanki (Broken Rice)", nameGu: "કણકી", nameHi: "कनकी" },
      { id: "i2", nameEn: "Dangar (Paddy)", nameGu: "ડાંગર", nameHi: "धान" },
    ];
    expect(fuzzyMatchItem("કણકી", items)?.id).toBe("i1");
    expect(fuzzyMatchItem("Dangar", items)?.id).toBe("i2");
  });
});

