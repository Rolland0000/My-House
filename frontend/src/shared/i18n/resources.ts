import enCommon from "./locales/en/common.json";
import frCommon from "./locales/fr/common.json";
import enHome from "./locales/en/home.json";
import frHome from "./locales/fr/home.json";
import enAbout from "./locales/en/about.json";
import frAbout from "./locales/fr/about.json";
import enContact from "./locales/en/contact.json";
import frContact from "./locales/fr/contact.json";
import enListings from "./locales/en/listings.json";
import frListings from "./locales/fr/listings.json";
import enSearch from "./locales/en/search.json";
import frSearch from "./locales/fr/search.json";
import enAuth from "./locales/en/auth.json";
import frAuth from "./locales/fr/auth.json";
import enProfile from "./locales/en/profile.json";
import frProfile from "./locales/fr/profile.json";
import enOwnerRequest from "./locales/en/ownerRequest.json";
import frOwnerRequest from "./locales/fr/ownerRequest.json";
import enAdmin from "./locales/en/admin.json";
import frAdmin from "./locales/fr/admin.json";

export const resources = {
  en: {
    common: enCommon,
    home: enHome,
    about: enAbout,
    contact: enContact,
    listings: enListings,
    search: enSearch,
    auth: enAuth,
    profile: enProfile,
    ownerRequest: enOwnerRequest,
    admin: enAdmin,
  },
  fr: {
    common: frCommon,
    home: frHome,
    about: frAbout,
    contact: frContact,
    listings: frListings,
    search: frSearch,
    auth: frAuth,
    profile: frProfile,
    ownerRequest: frOwnerRequest,
    admin: frAdmin,
  },
} as const;

export type Namespace = keyof (typeof resources)["en"];

export const NAMESPACES = Object.keys(resources.en) as Namespace[];
