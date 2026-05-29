import { describe, expect, it } from "vitest";
import {
  addressFromRecord,
  breweryId,
  breweryName,
  brewerySubjectId,
  breweryType,
  cityStateCountry,
  labelsFromRecord,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseBrewerySubjectId,
  priorityFromRecord,
  recordsFromSearchResponse,
  statusFromRecord,
  subjectFromRecord,
} from "./index";

const config = {
  apiUrl: "https://api.openbrewerydb.org/v1",
  query: "san diego",
  limit: 25,
};

const brewery = {
  id: "ef970757-fe42-416f-931d-722451f1f59c",
  name: "10 Barrel Brewing Co",
  brewery_type: "large",
  address_1: "1501 E St",
  city: "San Diego",
  state: "California",
  state_province: "California",
  postal_code: "92101-6618",
  country: "United States",
  longitude: "-117.129593",
  latitude: "32.714813",
  phone: "6195782311",
  website_url: "http://10barrel.com",
};

describe("Open Brewery DB brewery helpers", () => {
  it("builds ids", () => {
    expect(brewerySubjectId("ef970757-fe42-416f-931d-722451f1f59c")).toBe("openbrewerydb.brewery:ef970757-fe42-416f-931d-722451f1f59c");
    expect(parseBrewerySubjectId("openbrewerydb.brewery:ef970757-fe42-416f-931d-722451f1f59c")).toBe("ef970757-fe42-416f-931d-722451f1f59c");
    expect(() => parseBrewerySubjectId("openbrewerydb.brewery:not-valid")).toThrow(/expected id/);
  });

  it("maps records to subjects", () => {
    const subject = subjectFromRecord(config, brewery, "2026-05-29T19:30:00Z");
    expect(subject.id).toBe("openbrewerydb.brewery:ef970757-fe42-416f-931d-722451f1f59c");
    expect(subject.kind).toBe("openbrewerydb.brewery");
    expect(subject.title).toBe("10 Barrel Brewing Co");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("large");
    expect(subject.assignee).toBe("San Diego");
    expect(subject.priority).toBe(3);
    expect(subject.url).toBe("http://10barrel.com");
    expect(subject.custom?.brewery_type).toBe("large");
  });

  it("extracts brewery fields", () => {
    expect(breweryId(brewery)).toBe("ef970757-fe42-416f-931d-722451f1f59c");
    expect(breweryName(brewery)).toBe("10 Barrel Brewing Co");
    expect(breweryType(brewery)).toBe("large");
    expect(cityStateCountry(brewery)).toBe("San Diego, California, United States");
    expect(addressFromRecord(brewery)).toBe("1501 E St");
    expect(nativeStatus({ ...brewery, brewery_type: undefined })).toBe("brewery");
    expect(statusFromRecord({ ...brewery, brewery_type: "closed" })).toBe("cancelled");
    expect(priorityFromRecord({ ...brewery, brewery_type: "planning" })).toBe(4);
  });

  it("labels and filters records", () => {
    expect(labelsFromRecord(brewery)).toEqual(["openbrewerydb", "open-brewery-db", "brewery", "large", "type:large", "city:san-diego", "state:california", "country:united-states", "website"]);
    expect(matchesConfiguredFilters({ ...config, localQuery: "san diego" }, brewery)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "does-not-match" }, brewery)).toBe(false);
    expect(matchesFilters(config, brewery, { labels_all: ["openbrewerydb", "website"] })).toBe(true);
  });

  it("normalizes API responses", () => {
    expect(recordsFromSearchResponse([brewery])).toEqual([brewery]);
  });
});
