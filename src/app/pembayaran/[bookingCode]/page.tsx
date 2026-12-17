import { CustomerPaymentPortal } from "@/components/CustomerPaymentPortal";

export default async function PembayaranBookingPage({
  params,
}: {
  params: Promise<{ bookingCode: string }>;
}) {
  const { bookingCode } = await params;
  return <CustomerPaymentPortal initialBookingCode={decodeURIComponent(bookingCode)} />;
}
