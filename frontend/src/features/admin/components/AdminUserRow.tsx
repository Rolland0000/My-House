import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { Badge } from "../../../shared/components";
import { formatFullName } from "../../../shared/utils/format";
import { ROLE_BADGE_TONE, STATE_BADGE_TONE, userState } from "../adminUserBadges";
import type { AdminUser } from "../api";
import { AccountStateAction } from "./AccountStateAction";
import { DeleteUserAction } from "./DeleteUserAction";
import { RevokeOwnerAction } from "./RevokeOwnerAction";

const CELL_CLASSES = "px-4 py-3 align-middle";

interface AdminUserRowProps {
  user: AdminUser;
}

function AdminUserRow({ user }: AdminUserRowProps) {
  const { t } = useTranslation("admin");
  const { formatDate } = useFormatters();
  const noValue = t("common.noValue");
  const state = userState(user.is_active);

  return (
    <tr className="border-b border-border last:border-b-0">
      <td className={`${CELL_CLASSES} font-semibold text-text`}>
        {formatFullName(user.first_name, user.last_name) || noValue}
      </td>
      <td className={`${CELL_CLASSES} text-text-muted`}>{user.email}</td>
      <td className={`${CELL_CLASSES} whitespace-nowrap text-text-muted`}>
        {user.phone ?? noValue}
      </td>
      <td className={CELL_CLASSES}>
        <Badge tone={ROLE_BADGE_TONE[user.role]}>{t(`role.${user.role}`)}</Badge>
      </td>
      <td className={CELL_CLASSES}>
        <Badge tone={STATE_BADGE_TONE[state]}>{t(`accountState.${state}`)}</Badge>
      </td>
      <td className={`${CELL_CLASSES} text-text`}>
        {user.role === "owner" ? (
          <Link
            to={`/admin/listings?owner_id=${user.id}`}
            aria-label={t("users.listingsLabel", { count: user.listing_count, email: user.email })}
            className="font-semibold underline hover:text-ink-900"
          >
            {user.listing_count}
          </Link>
        ) : (
          user.listing_count
        )}
      </td>
      <td className={`${CELL_CLASSES} whitespace-nowrap text-text-muted`}>
        {formatDate(user.created_at)}
      </td>
      <td className={CELL_CLASSES}>
        {user.role !== "admin" && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {user.role === "owner" && <RevokeOwnerAction user={user} />}
            <AccountStateAction user={user} />
            <DeleteUserAction user={user} />
          </div>
        )}
      </td>
    </tr>
  );
}

export { AdminUserRow };
