import oliveoil from "@/assets/offer-oliveoil.jpg";
import pasta from "@/assets/offer-pasta.jpg";
import coffee from "@/assets/offer-coffee.jpg";
import spa from "@/assets/offer-spa.jpg";
import fashion from "@/assets/offer-fashion.jpg";
import bakery from "@/assets/offer-bakery.jpg";

export type Offer = {
  id: string;
  title: string;
  shop: string;
  shopId: string;
  image: string;
  expiresAt: string; // ISO
  discount: string;
  category: string;
  location: string;
  description?: string;
};

export const offers: Offer[] = [
  { id: "1", title: "Extra Virgin Olive Oil, Cold Pressed", shop: "Maltese Pantry", shopId: "maltese-pantry", image: oliveoil, expiresAt: "2026-06-02", discount: "−25%", category: "Gourmet", location: "Mdina" },
  { id: "2", title: "Tasting Menu for Two by the Marina", shop: "Porto Bianco", shopId: "porto-bianco", image: pasta, expiresAt: "2026-05-22", discount: "−30%", category: "Dining", location: "Sliema" },
  { id: "3", title: "Specialty Latte & Pastry Pairing", shop: "Casa Caffè", shopId: "casa-caffe", image: coffee, expiresAt: "2026-05-30", discount: "−20%", category: "Café", location: "Valletta" },
  { id: "4", title: "60-Minute Aromatherapy Ritual", shop: "Aurora Spa", shopId: "aurora-spa", image: spa, expiresAt: "2026-06-12", discount: "−35%", category: "Wellness", location: "St. Julian's" },
  { id: "5", title: "Linen Resort Shirt — Summer Edit", shop: "Atelier Notte", shopId: "atelier-notte", image: fashion, expiresAt: "2026-06-20", discount: "−15%", category: "Fashion", location: "Valletta" },
  { id: "6", title: "Sourdough Box, Daily Bake", shop: "Forno Lina", shopId: "forno-lina", image: bakery, expiresAt: "2026-05-19", discount: "−10%", category: "Bakery", location: "Birgu" },
];

export type Shop = {
  id: string;
  name: string;
  tagline: string;
  cover: string;
  logoText: string;
  description: string;
  rating: number;
  reviews: number;
  location: string;
};

export const shops: Shop[] = [
  { id: "maltese-pantry", name: "Maltese Pantry", tagline: "Island provisions, slowly made", cover: oliveoil, logoText: "MP", description: "A family-run pantry sourcing the finest olive oils, honeys, and conserves from across the Maltese islands.", rating: 4.9, reviews: 218, location: "Mdina" },
  { id: "porto-bianco", name: "Porto Bianco", tagline: "Coastal Mediterranean kitchen", cover: pasta, logoText: "PB", description: "A bright, marina-side restaurant celebrating Sicilian and Maltese flavors with seasonal tasting menus.", rating: 4.8, reviews: 412, location: "Sliema" },
  { id: "casa-caffe", name: "Casa Caffè", tagline: "Slow coffee, small batch", cover: coffee, logoText: "CC", description: "Specialty roastery and café in the heart of Valletta. Single-origin pours and house pastries.", rating: 4.7, reviews: 309, location: "Valletta" },
  { id: "aurora-spa", name: "Aurora Spa", tagline: "Quiet luxury wellness", cover: spa, logoText: "AS", description: "A serene retreat offering bespoke rituals, sound baths, and Mediterranean botanical treatments.", rating: 4.9, reviews: 156, location: "St. Julian's" },
];

export type Review = { id: string; name: string; comment: string; rating: number; date: string };
export const reviews: Review[] = [
  { id: "r1", name: "Anna M.", comment: "Beautifully presented and the flavors were unforgettable. Highly recommend.", rating: 5, date: "2 weeks ago" },
  { id: "r2", name: "James K.", comment: "Quiet, elegant atmosphere. Service was effortless.", rating: 5, date: "1 month ago" },
  { id: "r3", name: "Léa P.", comment: "Worth every euro. The team made us feel at home.", rating: 4, date: "1 month ago" },
];
