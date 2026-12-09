import { formatFullName } from "./format";

interface OwnedRow {
  owner: { id: string; first_name?: string | null; last_name?: string | null };
}

/** The owner's name, taken from a result that belongs to that owner; "" when none is known. */
export function ownerFilterName(ownerId: string, listings: readonly OwnedRow[]): string {
  // Results kept on screen while loading may belong to a previously filtered owner.
  const owner = listings.find((listing) => listing.owner.id === ownerId)?.owner;
  return owner ? formatFullName(owner.first_name, owner.last_name) : "";
}
