/**
 * Builds public/data/cities/<COUNTRY>.json — the city suggestions for the quote request form.
 *
 *   npx tsx scripts/data/build-city-lists.ts <folder with GeoNames files>
 *
 * Source: GeoNames (https://www.geonames.org), licensed CC BY 4.0. Download into one folder:
 *   https://download.geonames.org/export/dump/cities5000.zip   (unzip → cities5000.txt)
 *   https://download.geonames.org/export/dump/cities1000.zip   (unzip → cities1000.txt)
 *   https://download.geonames.org/export/dump/admin1CodesASCII.txt
 *
 * Each file is [city, state/region][] sorted by population (largest first). Places with
 * 5,000+ people are used; countries with few such places also get towns of 1,000+.
 * Re-run only to refresh the data; the output is committed.
 */
import fs from "node:fs";
import path from "node:path";
import { countryCodes } from "../../src/lib/countries";

const source = process.argv[2];
if (!source) throw new Error("Usage: npx tsx scripts/data/build-city-lists.ts <geonames folder>");
const outDir = path.resolve("public/data/cities");
const SMALL_COUNTRY = 25;

type City = { name: string; state: string; population: number };

const regions = new Map<string, string>();
for (const line of fs.readFileSync(path.join(source, "admin1CodesASCII.txt"), "utf8").split("\n")) {
  const [key, name] = line.split("\t");
  if (key && name) regions.set(key, name);
}

function load(file: string) {
  const byCountry = new Map<string, City[]>();
  for (const line of fs.readFileSync(path.join(source, file), "utf8").split("\n")) {
    const cols = line.split("\t");
    if (cols.length < 15) continue;
    const [, name, , , , , featureClass, , country, , admin1, , , , population] = cols;
    if (featureClass !== "P" || !name) continue;
    if (!byCountry.has(country)) byCountry.set(country, []);
    byCountry.get(country)!.push({ name: name.trim(), state: regions.get(`${country}.${admin1}`) ?? "", population: Number(population) || 0 });
  }
  return byCountry;
}

const large = load("cities5000.txt");
const small = load("cities1000.txt");

fs.mkdirSync(outDir, { recursive: true });
let total = 0;
for (const code of countryCodes) {
  const cities = (large.get(code)?.length ?? 0) >= SMALL_COUNTRY ? large.get(code)! : small.get(code) ?? large.get(code) ?? [];
  const seen = new Set<string>();
  const rows = cities
    .sort((a, b) => b.population - a.population || a.name.localeCompare(b.name))
    .filter((city) => {
      const key = `${city.name.toLowerCase()}|${city.state.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((city) => [city.name, city.state]);
  fs.writeFileSync(path.join(outDir, `${code}.json`), JSON.stringify(rows));
  total += rows.length;
}
console.log(`Wrote ${countryCodes.length} country files with ${total} cities to ${path.relative(process.cwd(), outDir)}.`);
