import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { CitiesSection } from "./CitiesSection";
import { HeroSection } from "./HeroSection";
import { HowItWorksSection } from "./HowItWorksSection";
import { LatestListingsSection } from "./LatestListingsSection";
import { OwnerCallSection } from "./OwnerCallSection";
import { TrustStrip } from "./TrustStrip";
import { UpcomingSection } from "./UpcomingSection";

/** Sets the page title and description in the visitor's language. */
function useHomeMeta() {
  const { t } = useTranslation("home");
  const title = t("meta.title");
  const description = t("meta.description");
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  }, [title, description]);
}

function HomePage() {
  useHomeMeta();
  return (
    <>
      <HeroSection />
      <TrustStrip />
      <LatestListingsSection />
      <CitiesSection />
      <HowItWorksSection />
      <UpcomingSection />
      <OwnerCallSection />
    </>
  );
}

export { HomePage };
