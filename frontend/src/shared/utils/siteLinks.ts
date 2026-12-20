/** Listing types offered as shortcuts. */
export const FEATURED_TYPES = ["apartment", "studio", "house", "room", "villa"] as const;

/** Cities put forward on the home page, in the menu and in the footer. */
export const FEATURED_CITIES = [
  { name: "Douala", neighborhoods: ["Bonapriso", "Akwa", "Bonamoussadi"] },
  { name: "Yaoundé", neighborhoods: ["Bastos", "Mvog-Mbi", "Odza"] },
  { name: "Kribi", neighborhoods: ["Mpalla"] },
] as const;

/** Announced on the site but not available yet. */
export const UPCOMING_OFFERS = ["homesForSale", "landForSale", "hotels"] as const;
export const UPCOMING_SERVICES = ["moving", "cleaning", "photography", "agents"] as const;

export const ABOUT_PATH = "/about";
export const CONTACT_PATH = "/contact";
/** Public guide: the steps and documents to become an owner. */
export const BECOME_OWNER_PATH = "/become-owner";
export const OWNER_REQUEST_PATH = "/owner-request";
export const OWNER_REQUEST_STATUS_PATH = "/owner-request/status";
export const OWNER_LISTINGS_PATH = "/owner/listings";
export const ADD_PROPERTY_PATH = "/owner/listings/new";
