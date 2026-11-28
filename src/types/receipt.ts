/**
 * Domain models for KhaataSnap groups, bills, and member settlements.
 *
 * Every monetary amount is stored as an integer number of paise. For example,
 * ₹149.50 is represented as `14950`. Timestamps are ISO 8601 strings.
 */

/** A person who can be included in a group and assigned a share of a bill. */
export interface Member {
  /** Stable identifier for this member. */
  id: string;
  /** Display name shown throughout the app. */
  name: string;
  /** Optional UPI address used when settling a balance. */
  upiId?: string;
  /** Color value used to identify this member visually. */
  avatarColor: string;
}

/** A collection of members who commonly share bills. */
export interface Group {
  /** Stable identifier for this group. */
  id: string;
  /** Human-readable group name. */
  name: string;
  /** IDs of members belonging to this group. */
  memberIds: string[];
  /** ISO 8601 timestamp indicating when the group was created. */
  createdAt: string;
}

/** A purchased item and the members sharing its cost. */
export interface ReceiptItem {
  /** Stable identifier for this item within the bill. */
  id: string;
  /** Item name as shown on the receipt. */
  name: string;
  /** Number of units purchased. */
  quantity: number;
  /** Price per unit, in integer paise. */
  unitPricePaise: number;
  /** Total price for this item, in integer paise. */
  totalPricePaise: number;
  /** IDs of one or more members who share this item. */
  assignedMemberIds: string[];
}

/** Additional bill amounts that are allocated among members. */
export interface ReceiptCharges {
  /** Combined CGST and SGST amount, in integer paise. */
  taxPaise: number;
  /** Delivery or packaging amount, in integer paise. */
  deliveryOrPackagingPaise: number;
  /** Discount amount applied to the bill, in integer paise. */
  discountPaise: number;
}

/** A receipt and its complete group bill. */
export interface Bill {
  /** Stable identifier for this bill. */
  id: string;
  /** ID of the group that shares this bill. */
  groupId: string;
  /** Short bill title. */
  title: string;
  /** ID of the member who paid the bill upfront. */
  paidByMemberId: string;
  /** Purchased items and their member assignments. */
  items: ReceiptItem[];
  /** Tax, delivery or packaging, and discount amounts. */
  charges: ReceiptCharges;
  /** Final amount due for the bill, in integer paise. */
  grandTotalPaise: number;
  /** Optional URI for the source receipt image. */
  receiptImageUri?: string;
  /** Present on a zero-item bill that records a completed member-to-member payment. */
  settlementTransfer?: SettlementTransfer;
  /** ISO 8601 timestamp indicating when the bill was created. */
  createdAt: string;
}

/** One member's item, charge, discount, and final bill allocation. */
export interface MemberShareBreakdown {
  /** ID of the member whose share is represented. */
  memberId: string;
  /** Member's allocated item subtotal, in integer paise. */
  itemsSubtotalPaise: number;
  /** Member's allocated tax amount, in integer paise. */
  taxSharePaise: number;
  /** Member's allocated delivery or packaging amount, in integer paise. */
  feeSharePaise: number;
  /** Member's allocated discount, in integer paise. */
  discountSharePaise: number;
  /** Member's final amount due after allocated charges and discount, in integer paise. */
  finalTotalPaise: number;
}

/** A payment from one member to another to settle a shared bill. */
export interface SettlementTransfer {
  /** ID of the member sending the settlement payment. */
  fromMemberId: string;
  /** ID of the member receiving the settlement payment. */
  toMemberId: string;
  /** Settlement amount, in integer paise. */
  amountPaise: number;
}
