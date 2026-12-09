import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  Pagination,
  Select,
  Spinner,
} from "../../../shared/components";
import { AdminSearchBox } from "./AdminSearchBox";
import { useOwnerRequestQueue } from "../hooks/useOwnerRequestQueue";
import { OWNER_REQUEST_STATUSES, OWNER_REQUEST_STATUS_TONE } from "../ownerRequestStatusBadge";

function OwnerRequestQueueList() {
  const { t } = useTranslation("admin");
  const { formatDate } = useFormatters();
  const statusOptions = [
    { value: "", label: t("queue.allStatuses") },
    ...OWNER_REQUEST_STATUSES.map((value) => ({ value, label: t(`requestStatus.${value}`) })),
  ];
  const [status, setStatus] = useState("pending");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const { data, isPending, error } = useOwnerRequestQueue({
    status: status || undefined,
    q: query || undefined,
    page,
  });

  function handleStatusChange(nextStatus: string) {
    setStatus(nextStatus);
    setPage(1);
  }

  function handleSearch(text: string) {
    setQuery(text);
    setPage(1);
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold text-ink-900">{t("queue.title")}</h1>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <AdminSearchBox target={t("queue.searchTarget")} value={query} onSearch={handleSearch} />
        <Select
          aria-label={t("queue.statusFilter")}
          className="w-44"
          value={status}
          options={statusOptions}
          onChange={(event) => handleStatusChange(event.target.value)}
        />
      </div>

      {isPending && (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      )}

      {error && <Alert variant="error">{t("queue.unavailable")}</Alert>}

      {!isPending && !error && data && data.data.length === 0 && (
        <EmptyState
          title={t("queue.emptyTitle")}
          description={query ? t("queue.emptySearch") : t("queue.emptyFilter")}
        />
      )}

      {!isPending && !error && data && data.data.length > 0 && (
        <div className="flex flex-col gap-3">
          {data.data.map((request) => {
            return (
              <Link key={request.id} to={`/admin/owner-requests/${request.id}`}>
                <Card
                  padding="sm"
                  className="flex items-center justify-between gap-4 transition hover:border-border-strong"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="font-semibold text-text">{request.full_name}</span>
                    <span className="text-sm text-text-muted">{request.email}</span>
                    <span className="text-sm text-text-muted">{request.phone}</span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <Badge tone={OWNER_REQUEST_STATUS_TONE[request.status]}>
                      {t(`requestStatus.${request.status}`)}
                    </Badge>
                    <span className="text-xs text-text-muted">
                      {formatDate(request.created_at)}
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}

          <Pagination
            page={data.pagination.page}
            totalPages={data.pagination.total_pages}
            onPageChange={setPage}
            className="mt-2 justify-center"
          />
        </div>
      )}
    </div>
  );
}

export { OwnerRequestQueueList };
