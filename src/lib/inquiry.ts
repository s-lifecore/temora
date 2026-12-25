export const INQUIRY_KINDS = {
  question: "使い方の質問",
  bug: "不具合の報告",
  request: "要望・感想",
  privacy: "個人情報について",
  business: "団体での利用・その他",
} as const;

export type InquiryKind = keyof typeof INQUIRY_KINDS;
