import { useNavigate } from "react-router";
import { OWNER_LISTINGS_PATH } from "../../../shared/utils/siteLinks";
import { useCreateListing } from "../hooks/useCreateListing";
import { ListingForm } from "./ListingForm";

function CreateListingPage() {
  const navigate = useNavigate();
  const mutation = useCreateListing();
  return (
    <ListingForm mode="create" mutation={mutation} onCancel={() => navigate(OWNER_LISTINGS_PATH)} />
  );
}

export { CreateListingPage };
