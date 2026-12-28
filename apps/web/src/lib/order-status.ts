/** What a customer reads about an order in each state. Used by the order page, the list and the live bar. */
export const ORDER_MESSAGES: Record<string, [string, string]> = {
  pending_payment: ["Payment pending", "Complete the payment to confirm your order."],
  rx_review: ["Verifying prescription", "A pharmacist is checking your prescription. This usually takes a few minutes."],
  awaiting_vendor: ["Order confirmed", "We've sent your order to a licensed pharmacy nearby."],
  vendor_accepted: ["Pharmacy accepted", "Your medicines are being picked and checked."],
  preparing: ["Being packed", "The pharmacist is packing your order."],
  ready_for_pickup: ["Packed", "Waiting for the delivery partner to pick it up."],
  searching_partner: ["Finding a delivery partner", "Assigning the nearest available partner."],
  partner_assigned: ["Delivery partner assigned", "They're heading to the pharmacy."],
  going_to_pickup: ["Partner heading to pharmacy", "Your order will be picked up shortly."],
  arrived_at_pharmacy: ["Partner at pharmacy", "Picking up your order."],
  picked_up: ["Picked up", "Your order is on the way."],
  out_for_delivery: ["On the way", "Share your delivery OTP only when you receive the package."],
  arrived_at_customer: ["Partner has arrived", "Please collect your order and share the OTP."],
  delivered: ["Delivered", "Get well soon!"],
  delivery_failed: ["Delivery attempt failed", "Our support team will contact you."],
  returned_to_vendor: ["Returned to pharmacy", "Any online payment will be refunded."],
  cancelled: ["Order cancelled", ""],
};

/** Steps of the progress line: confirmed, packed, on the way, delivered. */
export function orderStep(status: string): number {
  if (status === "delivered") return 4;
  if (["picked_up", "out_for_delivery", "arrived_at_customer"].includes(status)) return 3;
  if (["ready_for_pickup", "searching_partner", "partner_assigned", "going_to_pickup", "arrived_at_pharmacy"].includes(status)) return 2;
  return ["awaiting_vendor", "vendor_accepted", "preparing"].includes(status) ? 1 : 0;
}

/** One short line for the live bar, where the full sentence does not fit. */
export const ORDER_SHORT: Record<string, string> = {
  rx_review: "Usually takes a few minutes",
  awaiting_vendor: "Sent to a pharmacy",
  vendor_accepted: "Picking your medicines",
  preparing: "Packing your medicines",
  ready_for_pickup: "Waiting for the rider",
  searching_partner: "Finding a rider near you",
  partner_assigned: "Going to the pharmacy",
  going_to_pickup: "Going to the pharmacy",
  arrived_at_pharmacy: "Picking up your order",
  out_for_delivery: "Tap to see the map and your OTP",
  arrived_at_customer: "Tap to see your OTP",
  delivery_failed: "Our team will contact you",
  returned_to_vendor: "Tap to see details",
};
