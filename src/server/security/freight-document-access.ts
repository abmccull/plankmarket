export type FreightDocumentViewerRole = "buyer" | "seller" | "admin";

const SELLER_DOCUMENT_ALLOWED_ORDER_STATUSES = new Set([
  "confirmed",
  "processing",
  "shipped",
  "delivered",
]);

export function canViewFreightDocuments(params: {
  viewerRole: FreightDocumentViewerRole;
  orderStatus: string;
}): boolean {
  if (params.viewerRole === "admin") {
    return true;
  }
  if (params.viewerRole === "seller") {
    return SELLER_DOCUMENT_ALLOWED_ORDER_STATUSES.has(params.orderStatus);
  }
  return params.orderStatus === "delivered";
}
