export const adminStats = {
  shops: 248,
  offers: 1342,
  users: 18420,
  lotteryParticipants: 6512,
};

export const growthData = [
  { m: "Jan", users: 8200, offers: 620 },
  { m: "Feb", users: 9100, offers: 710 },
  { m: "Mar", users: 10200, offers: 820 },
  { m: "Apr", users: 11800, offers: 930 },
  { m: "May", users: 13400, offers: 1040 },
  { m: "Jun", users: 14900, offers: 1140 },
  { m: "Jul", users: 16200, offers: 1230 },
  { m: "Aug", users: 18420, offers: 1342 },
];

export const engagementData = [
  { day: "Mon", views: 4200, clicks: 980, saves: 320 },
  { day: "Tue", views: 5100, clicks: 1120, saves: 410 },
  { day: "Wed", views: 4800, clicks: 1080, saves: 380 },
  { day: "Thu", views: 6200, clicks: 1380, saves: 520 },
  { day: "Fri", views: 7400, clicks: 1640, saves: 610 },
  { day: "Sat", views: 8900, clicks: 1980, saves: 720 },
  { day: "Sun", views: 7600, clicks: 1720, saves: 640 },
];

export const topKeywords = [
  { kw: "pasta", count: 1240 },
  { kw: "spa malta", count: 980 },
  { kw: "olive oil", count: 870 },
  { kw: "coffee sliema", count: 720 },
  { kw: "valletta bakery", count: 640 },
];

export const recentActivity = [
  { id: 1, who: "Valletta Bakehouse", what: "published a new offer", when: "2m ago" },
  { id: 2, who: "Admin", what: "approved Sliema Spa registration", when: "18m ago" },
  { id: 3, who: "Lottery #14", what: "winner announced — Maria Camilleri", when: "1h ago" },
  { id: 4, who: "Mdina Coffee Co.", what: "received 12 new reviews", when: "3h ago" },
  { id: 5, who: "Admin", what: "suspended a flagged shop account", when: "yesterday" },
];

export const shopsList = [
  { id: "s1", name: "Valletta Bakehouse", category: "Bakery", status: "active", offers: 14, rating: 4.8, joined: "Jan 2024" },
  { id: "s2", name: "Mdina Coffee Co.", category: "Café", status: "active", offers: 9, rating: 4.7, joined: "Feb 2024" },
  { id: "s3", name: "Sliema Spa Retreat", category: "Wellness", status: "pending", offers: 0, rating: 0, joined: "May 2026" },
  { id: "s4", name: "Gozo Olive Press", category: "Gourmet", status: "active", offers: 6, rating: 4.9, joined: "Mar 2024" },
  { id: "s5", name: "Birgu Pasta House", category: "Restaurant", status: "active", offers: 11, rating: 4.6, joined: "Apr 2024" },
  { id: "s6", name: "Marsa Outlet", category: "Fashion", status: "suspended", offers: 3, rating: 3.2, joined: "Aug 2024" },
];

export const offersList = [
  { id: "o1", title: "Sourdough Sunday — 30% off", shop: "Valletta Bakehouse", status: "active", views: 4820, clicks: 612, expires: "May 30" },
  { id: "o2", title: "Spa Day Escape", shop: "Sliema Spa Retreat", status: "active", views: 3120, clicks: 410, expires: "Jun 12" },
  { id: "o3", title: "Family Pasta Night", shop: "Birgu Pasta House", status: "trending", views: 7820, clicks: 1240, expires: "May 24" },
  { id: "o4", title: "Cold Brew Bundle", shop: "Mdina Coffee Co.", status: "expired", views: 1820, clicks: 220, expires: "Apr 30" },
  { id: "o5", title: "Single Estate Olive Oil", shop: "Gozo Olive Press", status: "active", views: 2640, clicks: 380, expires: "Jul 02" },
];

export const usersList = [
  { id: "u1", name: "Maria Camilleri", email: "maria@mail.mt", age: 32, joined: "Mar 2024", engagement: "High" },
  { id: "u2", name: "Luca Borg", email: "luca@mail.mt", age: 28, joined: "Apr 2024", engagement: "Medium" },
  { id: "u3", name: "Sofia Vella", email: "sofia@mail.mt", age: 41, joined: "Jan 2024", engagement: "High" },
  { id: "u4", name: "Andrei Mifsud", email: "andrei@mail.mt", age: 24, joined: "Feb 2025", engagement: "Low" },
  { id: "u5", name: "Elena Grech", email: "elena@mail.mt", age: 36, joined: "Nov 2024", engagement: "High" },
];

export const ageGroups = [
  { group: "18–24", value: 18 },
  { group: "25–34", value: 36 },
  { group: "35–44", value: 24 },
  { group: "45–54", value: 14 },
  { group: "55+", value: 8 },
];

export const reportsList = [
  { id: "r1", target: "Review on Marsa Outlet", reason: "Spam content", status: "pending" },
  { id: "r2", target: "Offer: 'Free iPhone'", reason: "Misleading", status: "pending" },
  { id: "r3", target: "User @discount-bot", reason: "Bot behavior", status: "resolved" },
];

// shop owner mock
export const shopMyOffers = [
  { id: "m1", title: "Sourdough Sunday — 30% off", views: 4820, clicks: 612, saves: 184, status: "active", expires: "May 30" },
  { id: "m2", title: "Almond Croissant Box", views: 2210, clicks: 318, saves: 96, status: "active", expires: "Jun 04" },
  { id: "m3", title: "Easter Tray Bundle", views: 980, clicks: 110, saves: 32, status: "expired", expires: "Apr 12" },
];

export const shopReviews = [
  { id: "rv1", user: "Maria C.", rating: 5, text: "The sourdough is unreal. Will be back weekly.", when: "2d" },
  { id: "rv2", user: "Luca B.", rating: 4, text: "Lovely staff, croissants were a touch dry today.", when: "5d" },
  { id: "rv3", user: "Sofia V.", rating: 5, text: "Best bakery in Valletta, full stop.", when: "1w" },
];

export const shopViewingHours = [
  { h: "8a", v: 120 }, { h: "10a", v: 280 }, { h: "12p", v: 410 },
  { h: "2p", v: 330 }, { h: "4p", v: 260 }, { h: "6p", v: 380 },
  { h: "8p", v: 220 },
];
