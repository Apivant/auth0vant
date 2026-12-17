// Generic "fetch every page" loop for Auth0 Management API list endpoints that follow the
// default list behavior: a plain array response per page, requested with page/per_page. This is
// entity-agnostic by design - it knows nothing about clients, users, or any other resource, only
// how to walk pages. An entity's list() method supplies fetchPage, closing over its own request
// builder and whatever filter params the caller passed; this function just drives the loop.
//
// Stops at the first page shorter than the requested page size (including empty). On a tenant
// where the item count happens to be an exact multiple of per_page, that costs one extra, empty
// request - a deliberate trade for not depending on include_totals/total, whose field name
// (clients, users, ...) differs per entity's paginated response envelope.

const DEFAULT_PAGE_SIZE = 100;

export interface PaginateAllOptions {
  perPage?: number;
}

export async function paginateAll<TItem>(
  fetchPage: (pageParams: { page: number; per_page: number }) => Promise<TItem[]>,
  options?: PaginateAllOptions
): Promise<TItem[]> {
  const perPage = options?.perPage ?? DEFAULT_PAGE_SIZE;
  const items: TItem[] = [];
  let page = 0;

  for (;;) {
    const pageItems = await fetchPage({ page, per_page: perPage });
    items.push(...pageItems);

    if (pageItems.length < perPage) break;
    page += 1;
  }

  return items;
}

// The same "fetch every page" loop, for the handful of list endpoints that paginate by checkpoint
// (`from`/`take`) instead of offset (`page`/`per_page`) - client-grants is the first of these;
// confirmed against the SDK's own `ListClientGrantsRequestParameters`, which has no `page`/
// `per_page` at all.
//
// Two things this got wrong on first pass, both found by actually calling the real API rather
// than assuming from the request-side types alone:
// - The next page's cursor is an *opaque* `next` token the API itself returns (confirmed against
//   the SDK's own `ListClientGrantPaginatedResponseContent`/`ListConnectionsCheckpointPaginated-
//   ResponseContent`/etc, which all share this `{ next?: string, <items key>: T[] }` shape) - not
//   the last item's own id. A record's `id` happening to look like a valid cursor on some
//   endpoints doesn't mean it actually is one.
// - Passing `take` at all (which every page request here does) switches the response from a bare
//   array to that `{ next?, <items key>: [] }` envelope - confirmed by curling `/client-grants`
//   with and without `take`. So `fetchPage` has to hand back the normalized `{ items, next }`
//   shape itself (each entity's own envelope key, e.g. `client_grants`, differs) - this helper
//   stays agnostic of that key name, same as paginateAll stays agnostic of per-entity array keys.
export interface PaginateAllCheckpointOptions {
  take?: number;
}

export interface CheckpointPage<TItem> {
  items: TItem[];
  next?: string;
}

export async function paginateAllCheckpoint<TItem>(
  fetchPage: (pageParams: {
    from?: string;
    take: number;
  }) => Promise<CheckpointPage<TItem>>,
  options?: PaginateAllCheckpointOptions
): Promise<TItem[]> {
  const take = options?.take ?? DEFAULT_PAGE_SIZE;
  const items: TItem[] = [];
  let from: string | undefined;

  for (;;) {
    const page = await fetchPage({ from, take });
    items.push(...page.items);

    if (!page.next) break;
    from = page.next;
  }

  return items;
}
