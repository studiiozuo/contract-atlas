// Intellectual-property screen. Deterministic first pass over all text in a design brief/concept.
// "flagged" = a known brand, character, league/team, university or protected phrase → mandatory human review,
// cannot be approved without an explicit override. "review" = risky wording that needs a look.
// This is a risk filter, not legal advice: a clear result does not guarantee non-infringement.
const FLAG_TERMS = [
  // apparel & lifestyle brands
  "nike", "adidas", "supreme", "puma", "reebok", "under armour", "gucci", "louis vuitton", "chanel", "balenciaga", "off-white", "stussy", "carhartt", "patagonia", "the north face", "north face", "champion", "vans", "converse", "jordan", "yeezy", "bape", "palace", "kith",
  // automotive & motorsport marks
  "ferrari", "porsche", "lamborghini", "bmw", "mercedes", "audi", "harley", "harley-davidson", "ducati", "toyota", "honda", "nissan", "chevrolet", "chevy", "corvette", "mustang gt", "shelby", "nascar", "formula 1", "formula one", "f1 ", "indycar", "le mans", "red bull", "monster energy", "gulf oil", "castrol", "pennzoil", "michelin", "pirelli",
  // entertainment & characters
  "disney", "mickey", "minnie", "pixar", "marvel", "spider-man", "spiderman", "batman", "superman", "dc comics", "star wars", "jedi", "pokemon", "pikachu", "nintendo", "mario", "zelda", "sonic", "naruto", "one piece", "luffy", "dragon ball", "goku", "demon slayer", "jujutsu kaisen", "attack on titan", "studio ghibli", "totoro", "sanrio", "hello kitty", "looney tunes", "scooby", "simpsons", "barbie", "transformers", "harry potter", "hogwarts", "game of thrones", "stranger things", "yellowstone", "friends tv", "the office", "peanuts", "snoopy", "garfield",
  // leagues, events, teams
  "nfl", "nba", "mlb", "nhl", "mls", "ncaa", "fifa", "olympic", "olympics", "super bowl", "world series", "march madness", "lakers", "yankees", "cowboys", "patriots", "warriors", "red sox", "dodgers", "packers", "steelers", "chiefs", "bulls", "celtics",
  // universities (collegiate marks are licensed)
  "harvard", "yale", "princeton", "stanford", "mit ", "oxford university", "cambridge university", "notre dame", "alabama crimson", "michigan wolverines", "ucla", "usc trojans",
  // people
  "taylor swift", "beyonce", "elvis", "marilyn monroe", "michael jordan", "lebron", "messi", "ronaldo", "kanye", "drake", "bad bunny",
  // protected slogans / tech
  "just do it", "impossible is nothing", "got milk", "i'm lovin' it", "think different", "apple inc", "coca-cola", "coke", "pepsi", "starbucks", "mcdonald", "budweiser", "jack daniel", "jeep", "john deere", "caterpillar", "playstation", "xbox", "tiktok", "youtube", "instagram",
];
const REVIEW_TERMS = ["official", "licensed", "university", "college of", "national park", "team usa", "authentic", "trademark", "™", "®", "©", "fan club", "tribute", "parody", "inspired by", "anime character", "celebrity"];

export interface IpResult { status: "clear" | "review" | "flagged"; hits: string[]; note: string }

export function screenText(...parts: (string | undefined | null)[]): IpResult {
  const t = ` ${parts.filter(Boolean).join(" ").toLowerCase().replace(/[^a-z0-9™®©'\- ]+/g, " ")} `;
  const flagged = FLAG_TERMS.filter((term) => new RegExp(`(^|[^a-z0-9])${term.trim().replace(/[-]/g, "\\-")}([^a-z0-9]|$)`).test(t));
  const review = REVIEW_TERMS.filter((term) => t.includes(term));
  if (flagged.length)
    return { status: "flagged", hits: flagged.map((s) => s.trim()), note: "Contains a protected brand, character, league, school, person or slogan. Do not publish; revise the wording." };
  if (review.length) return { status: "review", hits: review, note: "Wording may imply affiliation or licensing. Review before approval." };
  return { status: "clear", hits: [], note: "No known protected terms found by the automated screen. This is a risk filter, not legal clearance." };
}
