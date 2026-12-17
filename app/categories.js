// Sorts ingredients into shopping list categories by name.
// The rules are checked in order and the first match wins, so specific rules
// come before general ones: "peanøttsmør" must hit Tørrvarer before "smør"
// hits Meieri, and "kyllingkraft" must hit Sauser before "kylling" hits Kjøtt.

// Display order, roughly the walk through a Norwegian grocery store.
export const CATEGORIES = [
  'Frukt og grønt',
  'Kjøtt og fisk',
  'Meieri og egg',
  'Tørrvarer',
  'Sauser og oljer',
  'Krydder',
  'Frysevarer',
  'Annet',
];

const RULES = [
  ['Annet', /grillspyd|kullsyre|vodka/],
  ['Krydder', /^salt\b|karri$|gastromat/],
  ['Frysevarer', /pommes|frossen|frosne/],
  ['Tørrvarer', /kokosmelk|peanøttsmør|soltørket|sylteagurk|hakkede tomater|hermetisk|tomatpure|sprøstekt|naan|tortilla|havregryn|semule|gjær|tipo|sammalt|^pasta|lasagne|tacolefse|tagliatelle|spagetti|spaghetti|nudler|(^|\s|jasmin|basmati)ris$|mel$|maisstivelse|sukker|honning|peanøtter|nøtter|sesamfrø|bakepulver|natron|jevning/],
  ['Sauser og oljer', /kraft|buljong|saus|soya|olje|eddik|balsamico|ketjap|sambal|pesto|tamarind|chili crisp|sriracha|vin$|sirup|sennep/],
  ['Krydder', /pulver|krydder|pepper|chiliflak|garam masala|fennikelfrø|kanel|kardemomme|five spice|spisskummen|bukkehorn|kajenne|muskat|tørket|^salt|timian|oregano/],
  ['Kjøtt og fisk', /kylling|biff|kjøtt|bacon|ribbe|andebryst|\blam(me)?\b|svin|torsk|laks|fisk|reker/],
  ['Meieri og egg', /fløte|melk|smør|margarin|\bost\b|ost$|parmesan|chevre|feta|mozzarella|creme fraiche|rømme|yoghurt|\begg\b|eggeplomme/],
  ['Frukt og grønt', /løk|ingefær|chili|paprika|tomat|agurk|mango|banan|lime|sitron|eple|gulr|potet|brokkoli|bønner|persille|koriander|basilikum|dill|sitrongress|avokado|salat|spinat|sopp|squash|granateple/],
];

// Things most kitchens always have. The shopping list puts these under
// "Har du dette hjemme?" instead of the main list. A name matches when it is
// exactly one of these, so "brunt sukker" and "sukker" are separate entries.
const PANTRY = new Set([
  // Salt and pepper
  'salt', 'flaksalt', 'fint salt', 'pepper', 'svart pepper', 'hvit pepper', 'nykvernet pepper',
  'grovkvernet svart pepper', 'salt og pepper', 'salt, pepper og sukker',
  // Sugar
  'sukker', 'brunt sukker', 'vaniljesukker',
  // Flour, thickening and raising agents
  'hvetemel', 'potetmel', 'maisstivelse', 'hvit jevning', 'jevning', 'natron', 'bakepulver',
  // Oil and water
  'olje', 'nøytral olje', 'olivenolje', 'solsikkeolje',
  'vann', 'kaldt vann', 'iskaldt vann',
  // Spice mixes we always have
  'tacokrydder',
  // Kitchen equipment
  'grillspyd',
]);

export const isPantry = (name) => PANTRY.has(fold(name));

const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');

export function categorize(name) {
  const n = fold(name);
  for (const [category, pattern] of RULES) if (pattern.test(n)) return category;
  return 'Annet';
}
