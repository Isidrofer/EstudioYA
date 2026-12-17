"use client";

/**
 * Datos de cobro del profesor (FE-19): alias y titular, que se guardan juntos con
 * `PUT /teachers/me/payment-info`. Sin ellos el profe no recibe reservas (BR-20). Nunca se
 * muestran en el perfil público: solo los ve el alumno de una reserva que espera el pago.
 */
import { teacherPaymentInfoSchema, type TeacherPaymentInfoDto } from "@estudioya/shared";
import { CircleAlertIcon, WalletIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSavePaymentInfo } from "@/hooks/use-teacher-payments";
import { apiErrorToFormErrors, issuesToFieldErrors, type FormErrors } from "@/lib/form-errors";

const FIELDS = ["paymentAlias", "paymentHolderName"] as const;
type Field = (typeof FIELDS)[number];

/** Un profe suspendido puede ver sus datos pero no cambiarlos: la API responde `403` y se muestra el motivo. */
export function PaymentInfoForm({ info }: { info: TeacherPaymentInfoDto }) {
  const save = useSavePaymentInfo();
  const [alias, setAlias] = useState(info.paymentAlias ?? "");
  const [holder, setHolder] = useState(info.paymentHolderName ?? "");
  const [errors, setErrors] = useState<FormErrors<Field>>({ fields: {} });
  const [saved, setSaved] = useState(false);
  const missing = !info.paymentAlias || !info.paymentHolderName;
  const unchanged =
    alias.trim() === (info.paymentAlias ?? "") && holder.trim() === (info.paymentHolderName ?? "");

  function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    const parsed = teacherPaymentInfoSchema.safeParse({
      paymentAlias: alias,
      paymentHolderName: holder,
    });
    if (!parsed.success) {
      setErrors({ fields: issuesToFieldErrors<Field>(parsed.error.issues) });
      const first = parsed.error.issues[0]?.path[0];
      document.getElementById(first === "paymentHolderName" ? "titular" : "alias")?.focus();
      return;
    }
    setErrors({ fields: {} });
    save.mutate(parsed.data, {
      onSuccess: (data) => {
        setAlias(data.paymentAlias ?? "");
        setHolder(data.paymentHolderName ?? "");
        setSaved(true);
      },
      onError: (error) => setErrors(apiErrorToFormErrors(error, FIELDS)),
    });
  }

  return (
    <section
      aria-labelledby="datos-cobro"
      className="rounded-xl border border-border bg-white p-6 shadow-sm"
    >
      <h2 id="datos-cobro" className="mb-1 flex items-center gap-2 font-semibold text-brand-navy">
        <WalletIcon className="size-5" aria-hidden="true" /> Datos de cobro
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Tus alumnos te transfieren directo a esta cuenta. EstudioYA no cobra comisión.
      </p>

      {missing && (
        <p
          role="status"
          className="mb-4 flex items-start gap-2 rounded-lg bg-yellow-100 px-3 py-2 text-sm text-yellow-900"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Todavía no cargaste tus datos de cobro: hasta que lo hagas, tus horarios no aparecen para
          reservar.
        </p>
      )}

      <form
        onSubmit={submit}
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        aria-label="Datos de cobro"
      >
        <div>
          <Label htmlFor="alias" className="mb-1">
            Alias
          </Label>
          <Input
            id="alias"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            maxLength={20}
            aria-invalid={errors.fields.paymentAlias ? true : undefined}
            aria-describedby={`alias-ayuda${errors.fields.paymentAlias ? " alias-error" : ""}`}
            className="h-9 bg-white font-mono"
          />
          <p id="alias-ayuda" className="mt-1 text-xs text-muted-foreground">
            De 6 a 20 caracteres: letras, números, punto y guion. Sirve el de cualquier banco o
            billetera.
          </p>
          {errors.fields.paymentAlias && (
            <p id="alias-error" className="mt-1 text-sm text-destructive">
              {errors.fields.paymentAlias}
            </p>
          )}
        </div>
        <div>
          <Label htmlFor="titular" className="mb-1">
            Titular de la cuenta
          </Label>
          <Input
            id="titular"
            value={holder}
            onChange={(e) => setHolder(e.target.value)}
            autoComplete="name"
            maxLength={120}
            aria-invalid={errors.fields.paymentHolderName ? true : undefined}
            aria-describedby={`titular-ayuda${errors.fields.paymentHolderName ? " titular-error" : ""}`}
            className="h-9 bg-white"
          />
          <p id="titular-ayuda" className="mt-1 text-xs text-muted-foreground">
            Tal como aparece cuando alguien te transfiere.
          </p>
          {errors.fields.paymentHolderName && (
            <p id="titular-error" className="mt-1 text-sm text-destructive">
              {errors.fields.paymentHolderName}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            No se muestran en tu perfil: solo los ve el alumno de una reserva que todavía espera el
            pago.
          </p>
          <Button
            type="submit"
            size="lg"
            disabled={save.isPending || unchanged}
            className="bg-brand-navy px-4 font-semibold text-white hover:bg-brand-navy/90"
          >
            {save.isPending ? "Guardando…" : "Guardar"}
          </Button>
        </div>
        {errors.form && (
          <p role="alert" className="text-sm text-destructive sm:col-span-2">
            {errors.form}
          </p>
        )}
        {saved && (
          <p role="status" className="text-sm text-green-800 sm:col-span-2">
            Guardamos tus datos de cobro.
          </p>
        )}
      </form>
    </section>
  );
}
