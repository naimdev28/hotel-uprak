import QRCode from "qrcode";
import type { GatewayChannel } from "./types";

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
      "Pindai kode QRIS Hotel Yeoyu menggunakan e-wallet atau mobile banking (mode simulasi).",
  },
  {
    id: "bca",
    method: "bank_transfer",
    label: "BCA Virtual Account",
    shortLabel: "BCA",
    bankName: "BCA",
    description: "Transfer simulasi melalui m-BCA, KlikBCA, atau ATM BCA.",
  },
  {
    id: "bri",
    method: "bank_transfer",
    label: "BRI Virtual Account",
    shortLabel: "BRI",
    bankName: "BRI",
    description: "Transfer simulasi melalui BRImo atau ATM BRI.",
  },
  {
    id: "bni",
    method: "bank_transfer",
    label: "BNI Virtual Account",
    shortLabel: "BNI",
    bankName: "BNI",
    description: "Transfer simulasi melalui BNI Mobile Banking atau ATM BNI.",
  },
  {
    id: "mandiri",
    method: "bank_transfer",
    label: "Mandiri Bill Payment",
    shortLabel: "Mandiri",
    bankName: "Mandiri",
    description:
      "Pembayaran simulasi melalui Livin' by Mandiri (Kode Perusahaan + Kode Bayar).",
  },
  {
    id: "permata",
    method: "bank_transfer",
    label: "Permata Virtual Account",
    shortLabel: "Permata",
    bankName: "Permata",
    description: "Transfer simulasi melalui PermataME atau ATM Bersama/Prima.",
  },
  {
    id: "cimb",
    method: "bank_transfer",
    label: "CIMB Niaga Virtual Account",
    shortLabel: "CIMB Niaga",
    bankName: "CIMB Niaga",
    description: "Transfer simulasi melalui OCTO Mobile atau ATM CIMB.",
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

function toSqlUtcTimestamp(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

function digitsOnly(input: string): string {
  return input.replace(/\D/g, "");
}

function buildSimulatedVa(
  channel: GatewayChannel,
  guestPhone: string,
  bookingCode: string
): { vaNumber: string | null; billerCode: string | null } {
  if (channel === "qris") {
    return { vaNumber: null, billerCode: null };
  }

  const phoneTail = digitsOnly(guestPhone).slice(-8).padStart(8, "0");
  const bookDigits = digitsOnly(bookingCode).slice(-4).padStart(4, "0");
  const suffix10 = `${phoneTail}${bookDigits.slice(-2)}`;
  const suffix12 = `${phoneTail}${bookDigits}`;

  switch (channel) {
    case "bca":
      return { vaNumber: `39010${suffix10}`, billerCode: null };
    case "bri":
      return { vaNumber: `88810${suffix10}`, billerCode: null };
    case "bni":
      return { vaNumber: `8808${suffix12}`, billerCode: null };
    case "mandiri":
      return { vaNumber: `89012${suffix10.slice(-7)}`, billerCode: "70012" };
    case "permata":
      return { vaNumber: `8562${suffix12}`, billerCode: null };
    case "cimb":
      return { vaNumber: `8059${suffix12}`, billerCode: null };
  }
}

export interface SimulatedChargeResult {
  orderId: string;
  transactionId: string;
  paymentMethod: "qris" | "bank_transfer";
  gatewayBank: GatewayChannel;
  bankName: string;
  recipientName: string;
  vaNumber: string | null;
  billerCode: string | null;
  qrCodeUrl: string | null;
  qrString: string | null;
  expiryTime: string;
}

export async function createSimulatedCharge(input: {
  orderId: string;
  amount: number;
  channel: GatewayChannel;
  bookingCode: string;
  guestPhone: string;
}): Promise<SimulatedChargeResult> {
  const channelMeta = getChannelMeta(input.channel);
  const year = new Date().getFullYear();
  const rand6 = String(Math.floor(100000 + Math.random() * 900000));
  const transactionId = `TRX-YEOYU-${year}-${rand6}`;
  const merchantName = "Hotel Yeoyu";

  const expiryMs =
    input.channel === "qris"
      ? Date.now() + 30 * 60 * 1000 // 30 minutes
      : Date.now() + 24 * 60 * 60 * 1000; // 24 hours
  const expiryTime = toSqlUtcTimestamp(new Date(expiryMs));

  let qrCodeUrl: string | null = null;
  let qrString: string | null = null;

  if (input.channel === "qris") {
    qrString = `YEOYU-SIM-QRIS|TRX:${transactionId}|BOOKING:${input.bookingCode}|MERCHANT:${merchantName}|AMOUNT:IDR ${Math.round(input.amount)}`;
    qrCodeUrl = await QRCode.toDataURL(qrString, {
      width: 320,
      margin: 2,
      color: {
        dark: "#263B40",
        light: "#FFFFFF",
      },
      errorCorrectionLevel: "M",
    });
  }

  const { vaNumber, billerCode } = buildSimulatedVa(
    input.channel,
    input.guestPhone,
    input.bookingCode
  );

  return {
    orderId: input.orderId,
    transactionId,
    paymentMethod: channelMeta.method,
    gatewayBank: input.channel,
    bankName: channelMeta.bankName,
    recipientName: merchantName,
    vaNumber,
    billerCode,
    qrCodeUrl,
    qrString,
    expiryTime,
  };
}
