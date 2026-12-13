// FBI NIBRS offense codes, as used in LAPD's "NIBR Code" column. The descriptions in the data are
// California statutes ("487(D)(1) - PC - F - Grand Theft Auto - GTA - 240"), hundreds of them;
// the code groups them into the ~60 offense categories every US police force reports.
const NAMES: Record<string, string> = {
  "09A": "Murder", "09B": "Negligent manslaughter", "09C": "Justifiable homicide",
  "100": "Kidnapping", "11A": "Rape", "11B": "Sodomy", "11C": "Sexual assault with an object", "11D": "Fondling",
  "120": "Robbery", "13A": "Aggravated assault", "13B": "Simple assault", "13C": "Intimidation and threats",
  "200": "Arson", "210": "Extortion", "220": "Burglary",
  "23A": "Pickpocketing", "23B": "Purse-snatching", "23C": "Shoplifting", "23D": "Theft from a building",
  "23E": "Theft from a coin machine", "23F": "Theft from a vehicle", "23G": "Theft of vehicle parts", "23H": "Other theft",
  "240": "Vehicle theft", "250": "Counterfeiting and forgery",
  "26A": "Swindles and false pretenses", "26B": "Credit card and ATM fraud", "26C": "Impersonation", "26D": "Welfare fraud",
  "26E": "Wire fraud", "26F": "Identity theft", "26G": "Hacking", "26H": "Money laundering",
  "270": "Embezzlement", "280": "Stolen property", "290": "Vandalism",
  "35A": "Drug offenses", "35B": "Drug equipment", "36A": "Incest", "36B": "Statutory rape", "370": "Pornography",
  "39A": "Betting", "39B": "Running gambling", "39C": "Gambling equipment", "39D": "Sports tampering",
  "40A": "Prostitution", "40B": "Promoting prostitution", "40C": "Buying prostitution",
  "510": "Bribery", "520": "Weapon law violations", "64A": "Human trafficking (sex)", "64B": "Human trafficking (labor)",
  "720": "Animal cruelty",
  "90A": "Bad checks", "90B": "Curfew and loitering", "90C": "Disorderly conduct", "90D": "Driving under the influence",
  "90E": "Drunkenness", "90F": "Family offenses", "90G": "Liquor law violations", "90H": "Peeping Tom",
  "90I": "Runaway", "90J": "Trespassing", "90Z": "All other offenses",
};

export const codeName = (code: string) => NAMES[code] ?? (code ? `Code ${code}` : "No code");

// The victims dataset lists the statutes of each victim ("459 - PC - F - Burglary - Residential - 220, ...");
// keep the first one, without the statute number and the NIBRS code around it.
export function statuteLabel(s: string) {
  const first = s.split(/,\s(?=[\dA-Z.()]+\s-\s)/)[0];
  const parts = first.split(" - ").map((p) => p.trim());
  const code = parts.at(-1) ?? "";
  // [statute, law, F/M, …description…, code]
  const desc = parts.slice(3, -1).join(" – ") || parts.slice(0, -1).join(" – ");
  return { label: desc.replace(/\s+/g, " "), code, multiple: first.length < s.length };
}
