/**
 * Uniform pagination for list endpoints.
 * Reads ?page=1&limit=20 (1-based), clamps to sane bounds, and returns skip/limit
 * plus a helper to build the response meta.
 */
export function parsePage(searchParams, { defLimit = 20, maxLimit = 100 } = {}) {
  let page  = parseInt(searchParams.get('page')  || '1', 10);
  let limit = parseInt(searchParams.get('limit') || String(defLimit), 10);
  if (!Number.isFinite(page)  || page  < 1) page  = 1;
  if (!Number.isFinite(limit) || limit < 1) limit = defLimit;
  if (limit > maxLimit) limit = maxLimit;
  return { page, limit, skip: (page - 1) * limit };
}

export function pageMeta(total, page, limit) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { total, page, limit, totalPages, hasMore: page < totalPages };
}
