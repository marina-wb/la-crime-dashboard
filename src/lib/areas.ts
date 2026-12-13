// The boundary file says "North Hollywood" and "West Los Angeles"; the crime data and the live API
// use short names. Normalize every spelling to one key before joining.
const ALIASES: Record<string, string> = { "n hollywood": "north hollywood", "west la": "west los angeles" };

export const areaKey = (name: string) => {
  const k = name.trim().replace(/\s+/g, " ").toLowerCase();
  return ALIASES[k] ?? k;
};

// Short display names, as LAPD writes them in the crime data.
const SHORT: Record<string, string> = { "north hollywood": "N Hollywood", "west los angeles": "West LA" };
export const shortName = (name: string) => SHORT[areaKey(name)] ?? name;
