/**
 * The parts of Utah a golfer would name, each a group of counties.
 *
 * Counties are exact but there are 29 of them, and nobody plans a round
 * by whether a course is in Emery or Sevier. Ordered north to south along
 * the Wasatch Front first, since that's where most of the courses are.
 */
export const REGIONS = [
  { id: "salt-lake", name: "Salt Lake", counties: ["Salt Lake", "Tooele"] },
  { id: "davis-weber", name: "Davis and Weber", counties: ["Davis", "Weber", "Morgan"] },
  { id: "utah-county", name: "Utah County", counties: ["Utah", "Juab"] },
  { id: "park-city-heber", name: "Park City and Heber", counties: ["Summit", "Wasatch"] },
  { id: "north", name: "Northern Utah", counties: ["Cache", "Box Elder", "Rich"] },
  { id: "st-george", name: "St. George and south", counties: ["Washington", "Iron", "Kane"] },
  {
    id: "central",
    name: "Central Utah",
    counties: ["Sanpete", "Sevier", "Millard", "Beaver", "Piute", "Wayne", "Garfield"],
  },
  {
    id: "east",
    name: "Eastern Utah",
    counties: ["Carbon", "Emery", "Grand", "San Juan", "Duchesne", "Uintah", "Daggett"],
  },
] as const;

export type Region = (typeof REGIONS)[number];

const BY_COUNTY = new Map<string, Region>();
for (const region of REGIONS) for (const county of region.counties) BY_COUNTY.set(county, region);

export const regionOf = (county: string): Region | undefined => BY_COUNTY.get(county);
export const findRegion = (id: string): Region | undefined => REGIONS.find((r) => r.id === id);
