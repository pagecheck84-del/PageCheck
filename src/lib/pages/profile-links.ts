import type {
  PublicPage,
  ReviewSort,
} from "@/lib/pages/profile-queries";

export function publicPageUrl(page: Pick<PublicPage, "platform" | "handle">) {
  return `/pages/${page.platform}/${encodeURIComponent(page.handle)}`;
}

export function publicPageReviewsUrl(
  page: Pick<PublicPage, "platform" | "handle">,
  sort: ReviewSort,
  pageNumber: number,
): string {
  const query = new URLSearchParams();
  if (sort === "helpful") {
    query.set("sort", "helpful");
  }
  if (pageNumber > 1) {
    query.set("page", String(pageNumber));
  }

  const search = query.toString();
  return `${publicPageUrl(page)}${search ? `?${search}` : ""}`;
}

export function parseReviewPage(value: string | undefined): number {
  if (!value || !/^[1-9]\d*$/.test(value)) {
    return 1;
  }

  const page = Number(value);
  return Number.isSafeInteger(page) ? page : 1;
}
