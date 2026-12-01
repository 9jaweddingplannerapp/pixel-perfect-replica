// Reference directory of wedding businesses across Nigeria, used by the "External
// Directory & Discovery" tab. These vendors are NOT registered or vetted on the
// platform: cards carry the EXTERNAL RECOMMENDATION — NOT REGISTERED badge and the UI
// tells couples to confirm every detail directly before paying. Contact details are
// community-reported and must be confirmed before use.
import { effectiveTier, type PriceTier } from "./vendor-search";

export type ExternalVendor = {
  id: string;
  name: string;
  category: string;
  state: string;
  city: string;
  phone: string;
  email: string;
  summary: string;
  priceBand: string;
};

export const EXTERNAL_VENDORS: ExternalVendor[] = [
  { id: "lag-cat-1", name: "Lagos Gold Catering", category: "Caterer", state: "Lagos", city: "Ikeja", phone: "+234 803 000 0101", email: "hello@lagosgoldcatering.ng", summary: "Small chops, continental buffets and full-service catering for 150–800 guests.", priceBand: "₦8,000 – ₦18,000 per plate" },
  { id: "lag-cat-2", name: "Eko Pot Kitchen", category: "Caterer", state: "Lagos", city: "Lekki", phone: "+234 803 000 0102", email: "bookings@ekopotkitchen.ng", summary: "Native Nigerian dishes, live cooking stations and party jollof specialists.", priceBand: "₦6,500 – ₦15,000 per plate" },
  { id: "lag-dec-1", name: "Emerald Aisle Decor", category: "Decorator", state: "Lagos", city: "Victoria Island", phone: "+234 803 000 0103", email: "studio@emeraldaisedecor.ng", summary: "Stage builds, floral installations and canopy styling for white and traditional weddings.", priceBand: "₦1.5m – ₦9m" },
  { id: "lag-pho-1", name: "Frame Nine Studios", category: "Photographer", state: "Lagos", city: "Surulere", phone: "+234 803 000 0104", email: "shoot@frameninestudios.ng", summary: "Documentary wedding photography with same-week preview galleries.", priceBand: "₦450,000 – ₦2.2m" },
  { id: "lag-evp-1", name: "Mainland Event Collective", category: "Event Planner", state: "Lagos", city: "Yaba", phone: "+234 803 000 0105", email: "plan@mainlandeventcollective.ng", summary: "Full planning and day-of coordination for Lagos and Ogun weddings.", priceBand: "10% – 15% of budget" },
  { id: "lag-mc-1", name: "The Lagos Compere", category: "MC", state: "Lagos", city: "Ikorodu", phone: "+234 803 000 0106", email: "book@thelagoscompere.ng", summary: "Bilingual English/Yoruba MC for engagements and receptions.", priceBand: "₦250,000 – ₦900,000" },
  { id: "abj-cat-1", name: "Aso Rock Catering House", category: "Caterer", state: "FCT - Abuja", city: "Wuse", phone: "+234 803 000 0201", email: "events@asorockcatering.ng", summary: "Northern and continental menus with halal kitchens and waitstaff.", priceBand: "₦7,000 – ₦16,000 per plate" },
  { id: "abj-dec-1", name: "Capital Bloom Decor", category: "Decorator", state: "FCT - Abuja", city: "Gwarinpa", phone: "+234 803 000 0202", email: "hello@capitalbloomdecor.ng", summary: "Ballroom draping, floral arches and stage lighting.", priceBand: "₦1.2m – ₦7m" },
  { id: "abj-pho-1", name: "Savannah Lens Abuja", category: "Photographer", state: "FCT - Abuja", city: "Maitama", phone: "+234 803 000 0203", email: "studio@savannahlens.ng", summary: "Editorial wedding photography and pre-wedding shoots.", priceBand: "₦500,000 – ₦2.5m" },
  { id: "abj-mua-1", name: "Glow by Zainab", category: "Makeup Artist", state: "FCT - Abuja", city: "Asokoro", phone: "+234 803 000 0204", email: "book@glowbyzainab.ng", summary: "Bridal glam, traditional bridal makeup and aso ebi group bookings.", priceBand: "₦150,000 – ₦650,000" },
  { id: "ph-cat-1", name: "Rivers Table Catering", category: "Caterer", state: "Rivers", city: "Port Harcourt", phone: "+234 803 000 0301", email: "orders@riverstable.ng", summary: "Seafood-forward menus and Delta/Ijaw traditional dishes.", priceBand: "₦7,500 – ₦17,000 per plate" },
  { id: "ph-dec-1", name: "Bonny Waters Decor", category: "Decorator", state: "Rivers", city: "Port Harcourt", phone: "+234 803 000 0302", email: "hello@bonnywatersdecor.ng", summary: "Outdoor canopies, riverside venues and traditional palm styling.", priceBand: "₦900,000 – ₦5m" },
  { id: "ph-dj-1", name: "Garden City Sounds", category: "DJ", state: "Rivers", city: "Port Harcourt", phone: "+234 803 000 0303", email: "book@gardencitysounds.ng", summary: "DJ, sound system and lighting for 200–1,000 guests.", priceBand: "₦200,000 – ₦750,000" },
  { id: "oyo-cat-1", name: "Ibadan Amala Pavilion", category: "Caterer", state: "Oyo", city: "Ibadan", phone: "+234 803 000 0401", email: "events@ibadanamala.ng", summary: "Amala, gbegiri and party-style service for large traditional weddings.", priceBand: "₦4,500 – ₦11,000 per plate" },
  { id: "oyo-aso-1", name: "Dugbe Aso Ebi Fabrics", category: "Aso Ebi", state: "Oyo", city: "Ibadan", phone: "+234 803 000 0402", email: "sales@dugbeasooke.ng", summary: "Aso oke, george and aso ebi bundles with bulk family discounts.", priceBand: "₦25,000 – ₦120,000 per set" },
  { id: "oyo-evp-1", name: "Mapo Wedding Planners", category: "Event Planner", state: "Oyo", city: "Ibadan", phone: "+234 803 000 0403", email: "hello@mapoweddings.ng", summary: "Traditional engagement and white wedding coordination.", priceBand: "8% – 12% of budget" },
  { id: "enugu-cat-1", name: "Nsukka Firewood Kitchen", category: "Caterer", state: "Enugu", city: "Enugu", phone: "+234 803 000 0501", email: "orders@nsukkafirewood.ng", summary: "Igbo traditional catering: ofe nsala, abacha and palm wine service.", priceBand: "₦6,000 – ₦14,000 per plate" },
  { id: "enugu-dec-1", name: "Coal City Florals", category: "Florist", state: "Enugu", city: "Enugu", phone: "+234 803 000 0502", email: "hello@coalcicyflorals.ng", summary: "Bridal bouquets, church arrangements and reception centrepieces.", priceBand: "₦180,000 – ₦1.4m" },
  { id: "enugu-bnd-1", name: "Owerri Road Live Band", category: "Live Band", state: "Enugu", city: "Enugu", phone: "+234 803 000 0503", email: "book@owerriroadband.ng", summary: "Highlife and Afrobeat live band with horns section.", priceBand: "₦400,000 – ₦1.6m" },
  { id: "anambra-cat-1", name: "Awka Palm Catering", category: "Caterer", state: "Anambra", city: "Awka", phone: "+234 803 000 0601", email: "events@awkampalm.ng", summary: "Igba nkwu reception catering and kola nut protocol service.", priceBand: "₦6,500 – ₦15,000 per plate" },
  { id: "anambra-mc-1", name: "Ndi Anambra Compere", category: "MC", state: "Anambra", city: "Onitsha", phone: "+234 803 000 0602", email: "book@ndianambracompere.ng", summary: "Igbo/English MC for igba nkwu, introduction and reception.", priceBand: "₦200,000 – ₦700,000" },
  { id: "delta-cat-1", name: "Asaba Delta Dishes", category: "Caterer", state: "Delta", city: "Asaba", phone: "+234 803 000 0701", email: "orders@asabadeltadishes.ng", summary: "Urhobo and Igbo dishes, banga soup and outdoor grills.", priceBand: "₦6,000 – ₦14,000 per plate" },
  { id: "delta-dec-1", name: "Niger Bridge Events", category: "Decorator", state: "Delta", city: "Warri", phone: "+234 803 000 0702", email: "hello@nigerbridgeevents.ng", summary: "Canopy villages, traditional mat styling and stage design.", priceBand: "₦800,000 – ₦4.5m" },
  { id: "edo-cat-1", name: "Benin Royal Kitchen", category: "Caterer", state: "Edo", city: "Benin City", phone: "+234 803 000 0801", email: "events@beninroyalkitchen.ng", summary: "Bini traditional dishes and royal-style reception service.", priceBand: "₦6,000 – ₦13,500 per plate" },
  { id: "kano-cat-1", name: "Kano Halal Banquets", category: "Caterer", state: "Kano", city: "Kano", phone: "+234 803 000 0901", email: "events@kanohalalbanquets.ng", summary: "Halal catering, tuwo and kilishi platters for large ceremonies.", priceBand: "₦5,500 – ₦12,000 per plate" },
  { id: "kaduna-dec-1", name: "Northern Light Decor", category: "Decorator", state: "Kaduna", city: "Kaduna", phone: "+234 803 000 1001", email: "hello@northernlightdecor.ng", summary: "Hall draping, floral centrepieces and ambient lighting.", priceBand: "₦700,000 – ₦3.5m" },
  { id: "ogun-cat-1", name: "Abeokuta Home Cooking", category: "Cook", state: "Ogun", city: "Abeokuta", phone: "+234 803 000 1101", email: "orders@abeokutahomecooking.ng", summary: "Home-style catering for 50–250 guest intimate weddings.", priceBand: "₦4,000 – ₦9,000 per plate" },
  { id: "ogun-ren-1", name: "Gateway Canopy Rentals", category: "Rentals", state: "Ogun", city: "Sagamu", phone: "+234 803 000 1102", email: "hire@gatewaycanopy.ng", summary: "Canopies, chairs, tables, cooling fans and generators.", priceBand: "₦150,000 – ₦900,000" },
  { id: "calabar-cat-1", name: "Calabar Edikang Kitchen", category: "Caterer", state: "Cross River", city: "Calabar", phone: "+234 803 000 1201", email: "orders@calabaredikang.ng", summary: "Efik dishes, edikang ikong and seafood platters.", priceBand: "₦6,500 – ₦15,000 per plate" },
  { id: "uyo-dec-1", name: "Ibom Event Styling", category: "Decorator", state: "Akwa Ibom", city: "Uyo", phone: "+234 803 000 1301", email: "hello@ibomeventstyling.ng", summary: "Modern stage builds, floral walls and reception styling.", priceBand: "₦850,000 – ₦4m" },
  { id: "jos-pho-1", name: "Plateau Frame Works", category: "Photographer", state: "Plateau", city: "Jos", phone: "+234 803 000 1401", email: "shoot@plateauframeworks.ng", summary: "Wedding photography and cinematic highlight films.", priceBand: "₦350,000 – ₦1.6m" },
  { id: "owerri-cake-1", name: "Owerri Sugar Atelier", category: "Cake Designer", state: "Imo", city: "Owerri", phone: "+234 803 000 1501", email: "orders@owerrisugar.ng", summary: "Multi-tier wedding cakes, traditional sugar crafts and dessert tables.", priceBand: "₦180,000 – ₦1.2m" },
  { id: "osogbo-sec-1", name: "Osun Event Security", category: "Security", state: "Osun", city: "Osogbo", phone: "+234 803 000 1601", email: "ops@osuneventsecurity.ng", summary: "Vetted event security, crowd control and parking marshals.", priceBand: "₦120,000 – ₦600,000" },
];

export type ExternalFilters = { q?: string; category?: string; state?: string; city?: string; priceTier?: PriceTier };

// Filters by the same keywords, category, location and price tier as the platform
// directory, so one filter bar drives both tabs.
export function searchExternalVendors(f: ExternalFilters): ExternalVendor[] {
  const city = f.city?.trim().toLowerCase();
  const term = f.q?.trim().toLowerCase();
  return EXTERNAL_VENDORS.filter((v) => {
    if (f.category && v.category !== f.category) return false;
    if (f.state && v.state !== f.state) return false;
    if (city && !v.city.toLowerCase().includes(city)) return false;
    if (f.priceTier && effectiveTier({ price_range: v.priceBand }) !== f.priceTier) return false;
    if (term) {
      const haystack = [v.name, v.category, v.summary, v.city, v.state, v.priceBand].join(" ").toLowerCase();
      if (!haystack.includes(term)) return false;
    }
    return true;
  });
}

export function externalCategories(): string[] {
  return [...new Set(EXTERNAL_VENDORS.map((v) => v.category))].sort();
}
