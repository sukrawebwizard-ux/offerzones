export type GoogleMapsShop = {
  name?: string | null;
  address?: string | null;
  city?: string | null;
  postcode?: string | null;
};

const normalizePart = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export function getGoogleMapsUrl(shop: GoogleMapsShop) {
  const queryParts = [
    normalizePart(shop.name),
    normalizePart(shop.address),
    normalizePart(shop.city),
    normalizePart(shop.postcode),
    "Malta",
  ].filter(Boolean);

  const query = queryParts.join(", ");

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
