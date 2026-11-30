// Starter traditions offered on the plans hub. Each one only pre-fills the plan form —
// the couple can change everything afterwards.
export type Tradition = {
  id: string;
  label: string;
  blurb: string;
  weddingType: "Traditional" | "White" | "Both";
  requirements: string;
};

export const TRADITIONS: Tradition[] = [
  {
    id: "yoruba",
    label: "Yoruba",
    blurb: "Introduction, engagement (idana) and white wedding",
    weddingType: "Both",
    requirements: "Yoruba engagement (idana), introduction of families, bride price presentation, aso oke and gele.",
  },
  {
    id: "igbo",
    label: "Igbo",
    blurb: "Igba nkwu, wine carrying and white wedding",
    weddingType: "Both",
    requirements: "Igbo traditional marriage (igba nkwu), wine carrying by the bride, kola nut and palm wine rites, bride price.",
  },
  {
    id: "hausa",
    label: "Hausa / Northern",
    blurb: "Kamu, daurin aure and reception",
    weddingType: "Both",
    requirements: "Hausa/Fulani rites: kamu, daurin aure, sadaki, walimah reception and separate men's and women's halls.",
  },
  {
    id: "niger-delta",
    label: "Niger Delta",
    blurb: "Eru iyawo, fishing rites and reception",
    weddingType: "Both",
    requirements: "Niger Delta traditional rites (e.g. Urhobo/Itsekiri/Ijaw): erun iyawo, fishing/net rites, canoe regatta and family protocols.",
  },
  {
    id: "inter-tribal",
    label: "Inter-tribal",
    blurb: "Two traditions plus one white wedding",
    weddingType: "Both",
    requirements: "Inter-tribal wedding: both families' traditional rites on one day, dual MCs and translators, two sets of attire.",
  },
  {
    id: "white",
    label: "White wedding only",
    blurb: "Church ceremony and reception",
    weddingType: "White",
    requirements: "Church wedding and reception only. No traditional rites planned.",
  },
];

export function traditionById(id: string | undefined | null) {
  return TRADITIONS.find((t) => t.id === id) ?? null;
}
