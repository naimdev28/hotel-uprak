import type {
  PaymentMethod,
  PaymentStatus,
  ReservationStatus,
  RoomStatus,
  RoomType,
  UserRole,
} from "@/lib/types";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  RESERVATION_STATUS_LABELS,
  ROLE_LABELS,
  ROOM_STATUS_LABELS,
} from "@/lib/format";

export function RoomStatusBadge({ status }: { status: RoomStatus }) {
  const styles: Record<RoomStatus, { pill: string; dot: string }> = {
    available: {
      pill: "bg-[#eaf5f4] text-[#175e5b] border-[#b9deda]",
      dot: "bg-[#278c88]",
    },
    occupied: {
      pill: "bg-[#ebf2f7] text-[#234866] border-[#c4d8e8]",
      dot: "bg-[#2b6cb0]",
    },
    cleaning: {
      pill: "bg-[#fef6e7] text-[#8a580c] border-[#f0d8a8]",
      dot: "bg-[#d69e2e]",
    },
    maintenance: {
      pill: "bg-[#fdf0f1] text-[#9b2c2c] border-[#f5c2c7]",
      dot: "bg-[#c53030]",
    },
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-xs font-medium ${styles[status].pill}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full ${styles[status].dot}`}
      />
      <span>{ROOM_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function ReservationStatusBadge({
  status,
}: {
  status: ReservationStatus;
}) {
  const styles: Record<ReservationStatus, { pill: string; dot: string }> = {
    reserved: {
      pill: "bg-[#fef6e7] text-[#8a580c] border-[#f0d8a8]",
      dot: "bg-[#d69e2e]",
    },
    checked_in: {
      pill: "bg-[#ebf2f7] text-[#234866] border-[#c4d8e8]",
      dot: "bg-[#2b6cb0]",
    },
    checked_out: {
      pill: "bg-[#eaf5f4] text-[#175e5b] border-[#b9deda]",
      dot: "bg-[#278c88]",
    },
    cancelled: {
      pill: "bg-[#f1f4f5] text-[#526066] border-[#d7e0e2]",
      dot: "bg-[#718096]",
    },
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-xs font-medium ${styles[status].pill}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full ${styles[status].dot}`}
      />
      <span>{RESERVATION_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function UserActiveBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-xs font-medium ${
        active
          ? "bg-[#eaf5f4] text-[#175e5b] border-[#b9deda]"
          : "bg-[#f1f4f5] text-[#526066] border-[#d7e0e2]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full ${
          active ? "bg-[#278c88]" : "bg-[#718096]"
        }`}
      />
      <span>{active ? "Aktif" : "Nonaktif"}</span>
    </span>
  );
}

export function RoomTypeLabel({ type }: { type: RoomType | string }) {
  const colors: Record<string, string> = {
    Standard: "text-[#4a5b62]",
    Superior: "text-[#1f7470]",
    Deluxe: "text-[#265073]",
    Suite: "text-[#263b40]",
  };

  return (
    <span className={`text-xs font-semibold ${colors[type] || colors.Standard}`}>
      {type}
    </span>
  );
}

export function RoleBadge({
  role,
  onDark = false,
}: {
  role: UserRole;
  onDark?: boolean;
}) {
  if (onDark) {
    const darkStyles: Record<UserRole, string> = {
      admin: "text-[#b9deda]",
      manajer: "text-[#a9d0e8]",
      petugas: "text-[#cbd7d9]",
    };
    return (
      <span className={`text-[11px] font-medium ${darkStyles[role]}`}>
        {ROLE_LABELS[role]}
      </span>
    );
  }

  const styles: Record<UserRole, string> = {
    admin: "bg-[#eaf5f4] text-[#175e5b] border-[#b9deda]",
    manajer: "bg-[#ebf2f7] text-[#234866] border-[#c4d8e8]",
    petugas: "bg-[#eef2f3] text-[#263b40] border-[#cfdadb]",
  };

  return (
    <span
      className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-xs font-medium ${styles[role]}`}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const styles: Record<PaymentStatus, { pill: string; dot: string }> = {
    unpaid: {
      pill: "bg-[#f1f4f5] text-[#526066] border-[#d7e0e2]",
      dot: "bg-[#718096]",
    },
    pending_payment: {
      pill: "bg-[#fef6e7] text-[#8a580c] border-[#f0d8a8]",
      dot: "bg-[#d69e2e]",
    },
    pending_verification: {
      pill: "bg-[#fef6e7] text-[#8a580c] border-[#f0d8a8]",
      dot: "bg-[#d69e2e]",
    },
    paid: {
      pill: "bg-[#eaf5f4] text-[#175e5b] border-[#b9deda]",
      dot: "bg-[#278c88]",
    },
    expired: {
      pill: "bg-[#f1f4f5] text-[#526066] border-[#d7e0e2]",
      dot: "bg-[#718096]",
    },
    failed: {
      pill: "bg-[#fdf0f1] text-[#9b2c2c] border-[#f5c2c7]",
      dot: "bg-[#c53030]",
    },
    rejected: {
      pill: "bg-[#fdf0f1] text-[#9b2c2c] border-[#f5c2c7]",
      dot: "bg-[#c53030]",
    },
  };

  const style = styles[status] || styles.unpaid;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style.pill}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full ${style.dot}`}
      />
      <span>{PAYMENT_STATUS_LABELS[status] || status}</span>
    </span>
  );
}

export function PaymentMethodBadge({ method }: { method: PaymentMethod }) {
  const style =
    method === "qris"
      ? "bg-[#eaf5f4] text-[#175e5b] border-[#b9deda]"
      : "bg-[#ebf2f7] text-[#234866] border-[#c4d8e8]";

  return (
    <span
      className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style}`}
    >
      {PAYMENT_METHOD_LABELS[method]}
    </span>
  );
}
