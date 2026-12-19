import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Alert, Button, EmptyState, Skeleton, buttonClasses } from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";
import { LISTINGS_PATH } from "../../../shared/utils/searchPath";
import { ListingCard, useListings, type ListingSummary } from "../../listings";
import { SectionHeading } from "./SectionHeading";

const LISTING_COUNT = 8;
const SKELETON_COUNT = 3;
/** Scroll positions can be fractional, so the edges are matched with a small margin. */
const SCROLL_EDGE_TOLERANCE_PX = 4;

const TRACK_CLASS =
  "flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth pb-3 [scrollbar-width:none]";
const SLIDE_CLASS = "w-[82%] flex-none snap-start sm:w-[46%] lg:w-[calc((100%-2.5rem)/3)]";

const ARROW_CLASS =
  "flex size-11 items-center justify-center rounded-sm border border-ink-600 bg-surface text-ink-600 transition-colors " +
  "hover:bg-ink-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus " +
  "disabled:cursor-not-allowed disabled:border-border disabled:bg-transparent disabled:text-rule-400";

function ListingCarousel({ listings }: { listings: ListingSummary[] }) {
  const { t } = useTranslation("home");
  const trackRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    function updateEdges() {
      if (!track) return;
      const atStart = track.scrollLeft <= SCROLL_EDGE_TOLERANCE_PX;
      const atEnd =
        track.scrollLeft + track.clientWidth >= track.scrollWidth - SCROLL_EDGE_TOLERANCE_PX;
      setEdges((current) =>
        current.atStart === atStart && current.atEnd === atEnd ? current : { atStart, atEnd }
      );
    }
    const observer = new ResizeObserver(updateEdges);
    observer.observe(track);
    track.addEventListener("scroll", updateEdges, { passive: true });
    return () => {
      observer.disconnect();
      track.removeEventListener("scroll", updateEdges);
    };
  }, [listings.length]);

  function scrollByPage(direction: 1 | -1) {
    const track = trackRef.current;
    track?.scrollBy({ left: direction * track.clientWidth });
  }

  const isScrollable = !(edges.atStart && edges.atEnd);

  return (
    <>
      <ul ref={trackRef} className={TRACK_CLASS}>
        {listings.map((listing) => (
          <li
            key={listing.id}
            className={cn(
              SLIDE_CLASS,
              "[&_a:hover_img]:scale-105 [&_img]:transition-transform [&_img]:duration-500 [&_img]:ease-out"
            )}
          >
            <ListingCard listing={listing} />
          </li>
        ))}
      </ul>
      {isScrollable && (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            aria-label={t("latest.previous")}
            disabled={edges.atStart}
            onClick={() => scrollByPage(-1)}
            className={ARROW_CLASS}
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t("latest.next")}
            disabled={edges.atEnd}
            onClick={() => scrollByPage(1)}
            className={ARROW_CLASS}
          >
            <ArrowRight className="size-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}

function LatestListingsSection() {
  const { t } = useTranslation(["home", "common"]);
  const { data, isPending, isFetching, error, refetch } = useListings({
    status: "available",
    perPage: LISTING_COUNT,
  });

  return (
    <section
      aria-labelledby="home-latest"
      className="mx-auto max-w-[1112px] px-4 pt-16 sm:px-7 lg:pt-20"
    >
      <SectionHeading
        id="home-latest"
        title={t("latest.title")}
        text={t("latest.text")}
        action={
          <Link to={LISTINGS_PATH} className={buttonClasses("secondary")}>
            {t("latest.all")}
          </Link>
        }
      />
      {isPending ? (
        <div className={TRACK_CLASS}>
          {Array.from({ length: SKELETON_COUNT }).map((_, index) => (
            <Skeleton key={index} variant="card" className={SLIDE_CLASS} />
          ))}
        </div>
      ) : data && data.data.length > 0 ? (
        <ListingCarousel listings={data.data} />
      ) : error ? (
        <Alert variant="error" title={t("latest.errorTitle")}>
          <Button variant="secondary" size="sm" isLoading={isFetching} onClick={() => refetch()}>
            {t("common:actions.retry")}
          </Button>
        </Alert>
      ) : (
        <EmptyState title={t("latest.emptyTitle")} description={t("latest.emptyText")} />
      )}
    </section>
  );
}

export { LatestListingsSection };
