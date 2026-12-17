import crypto from "node:crypto";
import type { GatewayChannel, PaymentRecordStatus } from "./types";

export interface MidtransConfig {
  configured: boolean;
  serverKey: string;
  isProduction: boolean;
  mode: "production" | "sandbox";
  apiBaseUrl: string;
  merchantName: string;
}

export const SUPPORTED_GATEWAY_CHANNELS: {
  id: GatewayChannel;
  method: "qris" | "bank_transfer";
  label: string;
  shortLabel: string;
  bankName: string;
  description: string;
}[] = [
  {
    id: "qris",
    method: "qris",
    label: "QRIS",
    shortLabel: "QRIS",
    bankName: "QRIS",
    description:
      "Pindai menggunakan GoPay, OVO, DANA, ShopeePay, BCA Mobile, Livin', BRImo, atau aplikasi berlogo QRIS.",
  },
  {
    id: "bca",
    method: "bank_transfer",
    label: "BCA Virtual Account",
    shortLabel: "BCA",
    bankName: "BCA",
    description: "Transfer melalui m-BCA, KlikBCA, atau ATM BCA.",
  },
  {
    id: "bri",
    method: "bank_transfer",
    label: "BRI Virtual Account",
    shortLabel: "BRI",
    bankName: "BRI",
    description: "Transfer melalui BRImo, Internet Banking BRI, atau ATM BRI.",
  },
  {
    id: "bni",
    method: "bank_transfer",
    label: "BNI Virtual Account",
    shortLabel: "BNI",
    bankName: "BNI",
    description: "Transfer melalui wondr / BNI Mobile Banking atau ATM BNI.",
  },
  {
    id: "mandiri",
    method: "bank_transfer",
    label: "Mandiri Bill Payment",
    shortLabel: "Mandiri",
    bankName: "Mandiri",
    description:
      "Bayar melalui Livin' by Mandiri atau ATM Mandiri (Kode Perusahaan + Kode Bayar).",
  },
  {
    id: "permata",
    method: "bank_transfer",
    label: "Permata Virtual Account",
    shortLabel: "Permata",
    bankName: "Permata",
    description: "Transfer melalui PermataME atau jaringan ATM Bersama/Prima.",
  },
  {
    id: "cimb",
    method: "bank_transfer",
    label: "CIMB Niaga Virtual Account",
    shortLabel: "CIMB Niaga",
    bankName: "CIMB Niaga",
    description: "Transfer melalui OCTO Mobile, OCTO Clicks, atau ATM CIMB.",
  },
];

export function isValidGatewayChannel(value: string): value is GatewayChannel {
  return SUPPORTED_GATEWAY_CHANNELS.some((c) => c.id === value);
}

export function getChannelMeta(channel: GatewayChannel) {
  return (
    SUPPORTED_GATEWAY_CHANNELS.find((c) => c.id === channel) ||
    SUPPORTED_GATEWAY_CHANNELS[0]
  );
}

export function getMidtransConfig(): MidtransConfig {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || "").trim();
  const isProduction =
    String(process.env.MIDTRANS_IS_PRODUCTION || "false").toLowerCase() ===
    "true";
  const merchantName =
    (process.env.MIDTRANS_MERCHANT_NAME || "Hotel Yeoyu").trim() ||
    "Hotel Yeoyu";

  return {
    configured: serverKey.length > 0,
    serverKey,
    isProduction,
    mode: isProduction ? "production" : "sandbox",
    apiBaseUrl: isProduction
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com",
    merchantName,
  };
}

function getAuthHeader(serverKey: string): string {
  return `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
}

export function mapMidtransStatus(
  transactionStatus?: string | null,
  fraudStatus?: string | null
): PaymentRecordStatus {
  const st = String(transactionStatus || "").toLowerCase();
  const fraud = String(fraudStatus || "").toLowerCase();

  if (st === "settlement") return "paid";
  if (st === "capture") {
    return fraud === "deny" ? "failed" : "paid";
  }
  if (st === "pending") return "pending_payment";
  if (st === "expire") return "expired";
  if (
    st === "deny" ||
    st === "cancel" ||
    st === "failure" ||
    st === "refund" ||
    st === "partial_refund"
  ) {
    return "failed";
  }
  return "pending_payment";
}

export function verifyMidtransWebhookSignature(params: {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
}): boolean {
  const cfg = getMidtransConfig();
  if (!cfg.configured || !params.signature_key) return false;

  const expected = crypto
    .createHash("sha512")
    .update(
      `${params.order_id}${params.status_code}${params.gross_amount}${cfg.serverKey}`
    )
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(params.signature_key.toLowerCase(), "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function formatSqlTimestamp(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  // Midtrans returns "YYYY-MM-DD HH:mm:ss"
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 19).replace("T", " ");
}

export interface MidtransChargeResult {
  orderId: string;
  transactionId: string;
  transactionStatus: string;
  mappedStatus: PaymentRecordStatus;
  paymentMethod: "qris" | "bank_transfer";
  gatewayBank: GatewayChannel;
  bankName: string;
  recipientName: string;
  vaNumber: string | null;
  billerCode: string | null;
  qrCodeUrl: string | null;
  qrString: string | null;
  expiryTime: string | null;
}

export async function chargeMidtrans(input: {
  orderId: string;
  amount: number;
  channel: GatewayChannel;
  bookingCode: string;
  roomLabel: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
}): Promise<MidtransChargeResult> {
  const cfg = getMidtransConfig();
  if (!cfg.configured) {
    throw new Error(
      "Payment gateway Midtrans belum dikonfigurasi (MIDTRANS_SERVER_KEY belum diisi)."
    );
  }

  const channelMeta = getChannelMeta(input.channel);
  const nameParts = input.guestName.trim().split(/\s+/);
  const firstName = nameParts[0] || "Tamu";
  const lastName = nameParts.slice(1).join(" ") || "Yeoyu";

  const payload: Record<string, unknown> = {
    transaction_details: {
      order_id: input.orderId,
      gross_amount: Math.round(input.amount),
    },
    item_details: [
      {
        id: input.bookingCode,
        price: Math.round(input.amount),
        quantity: 1,
        name: `Hotel Yeoyu - ${input.roomLabel}`.slice(0, 50),
      },
    ],
    customer_details: {
      first_name: firstName.slice(0, 50),
      last_name: lastName.slice(0, 50),
      email: input.guestEmail || "tamu@hotelyeoyu.id",
      phone: input.guestPhone,
    },
    custom_expiry:
      input.channel === "qris"
        ? { expiry_duration: 30, unit: "minute" }
        : { expiry_duration: 24, unit: "hour" },
  };

  if (input.channel === "qris") {
    payload.payment_type = "qris";
    payload.qris = { acquirer: "gopay" };
  } else if (input.channel === "mandiri") {
    payload.payment_type = "echannel";
    payload.echannel = {
      bill_info1: "Booking:",
      bill_info2: input.bookingCode,
    };
  } else if (input.channel === "permata") {
    payload.payment_type = "permata";
    payload.permata = {
      recipient_name: cfg.merchantName.slice(0, 20),
    };
  } else {
    payload.payment_type = "bank_transfer";
    payload.bank_transfer = { bank: input.channel };
  }

  const res = await fetch(`${cfg.apiBaseUrl}/v2/charge`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: getAuthHeader(cfg.serverKey),
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const data = await res.json();
  const statusCode = String(data?.status_code || res.status);

  if (!res.ok || (statusCode !== "200" && statusCode !== "201")) {
    const gatewayMsg =
      data?.status_message ||
      (Array.isArray(data?.validation_messages)
        ? data.validation_messages.join("; ")
        : null) ||
      "Midtrans menolak pembuatan transaksi.";
    throw new Error(`Midtrans (${statusCode}): ${gatewayMsg}`);
  }

  let vaNumber: string | null = null;
  let billerCode: string | null = null;
  let qrCodeUrl: string | null = null;
  const qrString: string | null =
    typeof data.qr_string === "string" ? data.qr_string : null;

  if (input.channel === "qris") {
    const actions: { name?: string; url?: string }[] = Array.isArray(
      data.actions
    )
      ? data.actions
      : [];
    const qrAction = actions.find(
      (a) => a.name === "generate-qr-code-v2" || a.name === "generate-qr-code"
    );
    qrCodeUrl = qrAction?.url || null;
  } else if (input.channel === "mandiri") {
    billerCode = data.biller_code ? String(data.biller_code) : null;
    vaNumber = data.bill_key ? String(data.bill_key) : null;
  } else if (input.channel === "permata") {
    vaNumber = data.permata_va_number
      ? String(data.permata_va_number)
      : null;
  } else if (Array.isArray(data.va_numbers) && data.va_numbers.length > 0) {
    vaNumber = data.va_numbers[0]?.va_number
      ? String(data.va_numbers[0].va_number)
      : null;
  }

  return {
    orderId: String(data.order_id || input.orderId),
    transactionId: String(data.transaction_id || ""),
    transactionStatus: String(data.transaction_status || "pending"),
    mappedStatus: mapMidtransStatus(data.transaction_status, data.fraud_status),
    paymentMethod: channelMeta.method,
    gatewayBank: input.channel,
    bankName: channelMeta.bankName,
    recipientName: cfg.merchantName,
    vaNumber,
    billerCode,
    qrCodeUrl,
    qrString,
    expiryTime: formatSqlTimestamp(data.expiry_time),
  };
}

export interface MidtransStatusResult {
  orderId: string;
  transactionId: string | null;
  statusCode: string;
  grossAmount: number;
  transactionStatus: string;
  fraudStatus: string | null;
  mappedStatus: PaymentRecordStatus;
  settlementTime: string | null;
  expiryTime: string | null;
}

export async function getMidtransTransactionStatus(
  orderId: string
): Promise<MidtransStatusResult> {
  const cfg = getMidtransConfig();
  if (!cfg.configured) {
    throw new Error("Payment gateway Midtrans belum dikonfigurasi.");
  }

  const res = await fetch(
    `${cfg.apiBaseUrl}/v2/${encodeURIComponent(orderId)}/status`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: getAuthHeader(cfg.serverKey),
      },
      cache: "no-store",
    }
  );

  const data = await res.json();
  const statusCode = String(data?.status_code || res.status);
  if (!res.ok && statusCode === "404") {
    throw new Error("Transaksi tidak ditemukan di Midtrans.");
  }

  return {
    orderId: String(data.order_id || orderId),
    transactionId: data.transaction_id ? String(data.transaction_id) : null,
    statusCode,
    grossAmount: Math.round(Number(data.gross_amount || 0)),
    transactionStatus: String(data.transaction_status || "pending"),
    fraudStatus: data.fraud_status ? String(data.fraud_status) : null,
    mappedStatus: mapMidtransStatus(data.transaction_status, data.fraud_status),
    settlementTime: formatSqlTimestamp(data.settlement_time),
    expiryTime: formatSqlTimestamp(data.expiry_time),
  };
}

export async function cancelMidtransTransaction(orderId: string): Promise<void> {
  const cfg = getMidtransConfig();
  if (!cfg.configured) return;
  try {
    await fetch(`${cfg.apiBaseUrl}/v2/${encodeURIComponent(orderId)}/cancel`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: getAuthHeader(cfg.serverKey),
      },
      cache: "no-store",
    });
  } catch {
    // Best-effort cancel when customer switches payment method
  }
}
