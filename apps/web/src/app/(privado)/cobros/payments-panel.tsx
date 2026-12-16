"use client";

/**
 * Panel de cobros del profesor (FE-19, diseño de `/mockups/cobros`). Tres partes:
 *  1. Datos de cobro: alias y titular (`/teachers/me/payment-info`).
 *  2. Por confirmar: reservas con pago informado y sin aviso todavía, para confirmar ("Me llegó")
 *     o rechazar con motivo, y bajar el comprobante (BR-12).
 *  3. Devoluciones pendientes: canceladas con `refundDue`, para marcar "Devolución hecha" (BR-13).
 * Solo para profesores aprobados (los suspendidos pueden mirar, pero la API no les deja cambiar nada). El acceso lo decide la API:
 * `404` sin perfil de profesor y `409` con la solicitud sin aprobar.
 */
import type { BookingDto } from "@estudioya/shared";
import { InboxIcon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  TEACHER_LIST_PAGE_SIZE,
  usePaymentInfo,
  useTeacherBookings,
} from "@/hooks/use-teacher-payments";
import { isApiError } from "@/lib/api";
import { PendingPaymentItem, PendingRefundItem } from "./booking-payment-item";
import { PaymentInfoForm } from "./payment-info-form";

function Section({
  id,
  title,
  count,
  notice,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  /** Aviso de una reserva que cambió mientras el profe la miraba (`409`). */
  notice?: string | null;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-lg font-semibold text-brand-navy">
        {title}
        {count !== undefined && ` (${count})`}
      </h2>
      {notice && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
          {notice}
        </p>
      )}
      {children}
    </section>
  );
}

function ListState({
  pending,
  error,
  onRetry,
  empty,
  emptyIcon,
}: {
  pending: boolean;
  error: boolean;
  onRetry: () => void;
  empty: string;
  emptyIcon: ReactNode;
}) {
  if (pending) {
    return (
      <div aria-busy="true" aria-label="Cargando…" className="space-y-3">
        {[0, 1].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        <p className="text-muted-foreground">No pudimos cargar esta lista.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Reintentar
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl bg-muted/40 px-4 py-8 text-center">
      <span className="text-muted-foreground [&_svg]:size-6">{emptyIcon}</span>
      <p className="text-sm text-muted-foreground">{empty}</p>
    </div>
  );
}

/** Aviso si una lista llegó al tope de la API (no debería pasar con lo pendiente de un profe). */
function MoreThanShown({ total }: { total: number }) {
  if (total <= TEACHER_LIST_PAGE_SIZE) return null;
  return (
    <p className="text-xs text-muted-foreground">
      Se muestran {TEACHER_LIST_PAGE_SIZE} de {total}. Resolvé estas y aparecen las que siguen.
    </p>
  );
}

function PendingPayments() {
  const reported = useTeacherBookings("PAYMENT_REPORTED");
  const waiting = useTeacherBookings("PENDING_PAYMENT");
  // Primero las que el alumno ya avisó (hay que mirar la cuenta), después las que todavía no.
  const items: BookingDto[] = [...(reported.data?.data ?? []), ...(waiting.data?.data ?? [])];
  const total = (reported.data?.meta.total ?? 0) + (waiting.data?.meta.total ?? 0);
  const pending = reported.isPending || waiting.isPending;
  const error = reported.isError || waiting.isError;
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <Section
      id="por-confirmar"
      title="Por confirmar"
      count={pending || error ? undefined : total}
      notice={notice}
    >
      <p className="text-sm text-muted-foreground">
        Confirmá cada pago cuando lo veas en tu cuenta: recién ahí la clase queda confirmada y el
        alumno recibe el link. Tenés tiempo hasta que empieza la clase; a las 24 h del aviso te lo
        recordamos.
      </p>
      {items.length > 0 ? (
        <>
          <ul className="space-y-3">
            {items.map((b) => (
              <PendingPaymentItem key={b.id} b={b} onConflict={setNotice} />
            ))}
          </ul>
          <MoreThanShown
            total={Math.max(reported.data?.meta.total ?? 0, waiting.data?.meta.total ?? 0)}
          />
        </>
      ) : (
        <ListState
          pending={pending}
          error={error}
          onRetry={() => {
            void reported.refetch();
            void waiting.refetch();
          }}
          empty="No tenés pagos por confirmar."
          emptyIcon={<InboxIcon />}
        />
      )}
    </Section>
  );
}

function PendingRefunds() {
  const cancelled = useTeacherBookings("CANCELLED");
  const items = (cancelled.data?.data ?? []).filter((b) => b.canMarkRefundDone);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <Section
      id="devoluciones"
      title="Devoluciones pendientes"
      count={cancelled.isSuccess ? items.length : undefined}
      notice={notice}
    >
      {items.length > 0 ? (
        <>
          <ul className="space-y-3">
            {items.map((b) => (
              <PendingRefundItem key={b.id} b={b} onConflict={setNotice} />
            ))}
          </ul>
          <MoreThanShown total={cancelled.data?.meta.total ?? 0} />
        </>
      ) : (
        <ListState
          pending={cancelled.isPending}
          error={cancelled.isError}
          onRetry={() => void cancelled.refetch()}
          empty="No tenés devoluciones pendientes."
          emptyIcon={<RotateCcwIcon />}
        />
      )}
    </Section>
  );
}

function NotATeacher({ underReview }: { underReview: boolean }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-2xl font-bold text-brand-navy">Cobros</h1>
      <p className="mt-3 text-muted-foreground">
        {underReview
          ? "Vas a poder cargar tus datos de cobro y recibir pagos cuando aprobemos tu solicitud."
          : "Esta sección es para profesores. Si querés dar clases, completá tu solicitud."}
      </p>
      <Link
        href="/quiero-ser-profesor"
        className={cn(
          buttonVariants({ size: "lg" }),
          "mt-6 bg-brand-orange-strong px-4 font-semibold text-white hover:opacity-90",
        )}
      >
        {underReview ? "Ver mi solicitud" : "Quiero ser profesor"}
      </Link>
    </div>
  );
}

export default function PaymentsPanel() {
  const info = usePaymentInfo();

  if (info.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label="Cargando…"
        className="mx-auto max-w-3xl space-y-4 px-4 py-10"
      >
        <div className="h-10 w-40 animate-pulse rounded-lg bg-muted" />
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (info.isError) {
    const status = isApiError(info.error) ? info.error.status : 0;
    if (status === 404 || status === 409) return <NotATeacher underReview={status === 409} />;
    return (
      <div role="alert" className="mx-auto max-w-xl space-y-3 px-4 py-16 text-center">
        <p className="text-muted-foreground">No pudimos cargar tus cobros.</p>
        <Button variant="outline" onClick={() => info.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold text-brand-navy">Cobros</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tus alumnos te pagan por transferencia directa. Confirmá cada pago cuando lo veas en tu
          cuenta.
        </p>
      </div>
      <PaymentInfoForm info={info.data} />
      <PendingPayments />
      <PendingRefunds />
    </div>
  );
}
